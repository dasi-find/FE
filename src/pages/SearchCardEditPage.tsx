import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, CircleAlert } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router-dom'

import { ApiError } from '../api/apiError'
import { useBack } from '../app/router/useBack'
import { BackLink } from '../app/router/BackLink'
import { getCurrentUser } from '../features/auth/model/authSessionStore'
import { removeSearchCardCandidates } from '../features/candidate/api/candidateCache'
import { startCandidateCheck, stopCandidateCheck } from '../features/candidate/api/candidateCheck'
import {
  getSearchCard,
  requestSearchCardAnalysis,
  updateSearchCard,
  type SearchCardAnalysis,
  type SearchCardDetail,
  type UpdateSearchCardRequest,
} from '../features/searchCard/api/searchCardApi'
import { useDraftImages } from '../features/searchCard/api/useDraftImages'
import { useManualAnalysis } from '../features/searchCard/api/useManualAnalysis'
import { AnalysisSuggestions } from '../features/searchCard/components/AnalysisSuggestions'
import { EditPhotos, type EditPhoto } from '../features/searchCard/components/EditPhotos'
import { PhotoConsent } from '../features/searchCard/components/PhotoConsent'
import {
  BasicFields,
  DateTimeFields,
  FeatureField,
  PlaceFields,
  SearchInput,
  SearchSection,
} from '../features/searchCard/components/SearchCardFields'
import { assertPhotoConsentSupport } from '../features/searchCard/model/searchCardAnalysis'
import {
  categoryOptions,
  getLostTimes,
  parseColors,
  type LostTimeMode,
  type SearchCardCategory,
  type SearchCardDraft,
} from '../features/searchCard/model/searchCardDraft'
import {
  basicInfoSchema,
  editableDetailsSchema,
  issuesByField,
  lostInfoSchema,
} from '../features/searchCard/model/searchCardSchemas'

type FieldErrors = Record<string, string>
type EditValues = Omit<
  UpdateSearchCardRequest,
  'analysisId' | 'imageIds' | 'photoAnalysisConsent' | 'expectedAnalysisId'
>
type Action = 'analyze' | 'save' | 'manual'

class PhotoConsentError extends Error {}
class StaleCard extends PhotoConsentError {
  constructor() {
    super(
      '카드가 변경되어 저장하지 못했어요. 수정 화면을 다시 열어 사진과 동의 상태를 확인해 주세요.',
    )
  }
}
class UnconfirmedRevocation extends PhotoConsentError {
  constructor() {
    super(
      '사진 분석 동의 철회를 확인하지 못했어요. 수정 화면을 다시 열어 동의 상태를 확인해 주세요.',
    )
  }
}
class UnconfirmedPhotoChange extends Error {}
class AnalysisFailed extends Error {}
class UploadFailed extends Error {}

function editErrorMessage(error: Error) {
  if (error instanceof PhotoConsentError) return error.message
  if (error instanceof UnconfirmedPhotoChange)
    return '사진 변경을 확인하지 못했어요. 다시 저장하기 전에 카드 상세에서 사진을 확인해 주세요.'
  if (error instanceof AnalysisFailed)
    return '분석에 실패해 저장하지 못했어요. 다시 시도하거나 분석 없이 저장할 수 있어요.'
  if (error instanceof UploadFailed)
    return '사진을 올리지 못했어요. 다시 저장하면 실패한 사진만 올려요.'
  return '수색카드를 저장하지 못했어요. 다시 시도해 주세요.'
}

export function SearchCardEditPage() {
  const { searchCardId } = useParams()
  const { state } = useLocation()
  const parsedSearchCardId = Number(searchCardId)
  const isValidId = Number.isSafeInteger(parsedSearchCardId) && parsedSearchCardId > 0
  const searchCardQuery = useQuery({
    queryKey: ['search-card', parsedSearchCardId],
    queryFn: () => getSearchCard(parsedSearchCardId),
    enabled: isValidId,
  })

  return (
    <main className="candidate-shell">
      <section className="candidate-screen">
        <header className="candidate-header">
          <BackLink
            to={isValidId ? `/search-cards/${parsedSearchCardId}` : '/search-cards'}
            aria-label="수색카드 상세로 돌아가기"
            state={state}
          >
            <ChevronLeft size={27} aria-hidden="true" />
          </BackLink>
          <strong>수색카드 수정</strong>
        </header>

        <div className="candidate-page-content search-card-edit-content">
          {!isValidId && (
            <EditState
              title="잘못된 수색카드예요."
              description="수색카드 목록에서 다시 선택해 주세요."
              listLink
            />
          )}

          {isValidId && searchCardQuery.isPending && (
            <div
              className="search-card-detail-loading"
              aria-label="수색카드 수정 정보를 불러오는 중"
              aria-busy="true"
            >
              <span />
              <span />
              <span />
            </div>
          )}

          {isValidId && searchCardQuery.isError && (
            <EditState
              title="수색카드를 불러오지 못했어요."
              description="잠시 후 다시 시도해 주세요."
              isRetrying={searchCardQuery.isFetching}
              onRetry={() => searchCardQuery.refetch()}
            />
          )}

          {searchCardQuery.data && searchCardQuery.data.status !== 'ACTIVE' && (
            <EditState
              title="수정할 수 없는 수색카드예요."
              description="수색 중인 카드만 수정할 수 있어요."
              detailId={searchCardQuery.data.id}
            />
          )}

          {searchCardQuery.data?.status === 'ACTIVE' && (
            <SearchCardEditForm key={searchCardQuery.data.id} searchCard={searchCardQuery.data} />
          )}
        </div>
      </section>
    </main>
  )
}

function SearchCardEditForm({ searchCard }: { searchCard: SearchCardDetail }) {
  const back = useBack()
  const { state } = useLocation()
  const queryClient = useQueryClient()
  const [draft, setDraft] = useState<SearchCardDraft>(() => toDraft(searchCard))
  const [material, setMaterial] = useState(searchCard.material ?? '')
  const [errors, setErrors] = useState<FieldErrors>({})
  // Keep the revision the user actually reviewed, even after a background refetch.
  const [expectedAnalysisId] = useState(searchCard.analysis?.analysisId)
  const [initialPhotos] = useState(() => searchCard.images ?? [])
  const [photos, setPhotos] = useState<EditPhoto[]>(initialPhotos)
  const [consent, setConsent] = useState(
    () => initialPhotos.length > 0 && searchCard.photoAnalysisConsent === true,
  )
  const [analysis, setAnalysis] = useState<SearchCardAnalysis | null>(null)
  const reviewRef = useRef<HTMLDivElement>(null)
  const manualAnalysis = useManualAnalysis()
  const uploads = useDraftImages(photos)
  const photosChanged =
    photos.length !== initialPhotos.length ||
    photos.some((photo, index) => !('id' in photo) || photo.id !== initialPhotos[index]?.id)
  const active = useRef(false)
  const userId = getCurrentUser()?.id

  useEffect(() => {
    active.current = true
    return () => {
      active.current = false
    }
  }, [])

  useEffect(() => {
    if (!analysis) return
    reviewRef.current?.focus({ preventScroll: true })
    reviewRef.current?.scrollIntoView?.({ block: 'start' })
  }, [analysis])

  async function prepareImages() {
    try {
      return await uploads.prepare()
    } catch (error) {
      throw new UploadFailed('사진을 올리지 못했어요.', { cause: error })
    }
  }

  const updateMutation = useMutation({
    mutationFn: async ({ action, material, ...fields }: EditValues & { action: Action }) => {
      const payload = { ...fields, imageIds: [] as number[], photoAnalysisConsent: consent }
      if (action === 'analyze') {
        if (consent) {
          payload.imageIds = await prepareImages()
          // A different device may have revoked consent since this form was opened.
          if (expectedAnalysisId != null && initialPhotos.length) {
            const latest = await getSearchCard(searchCard.id)
            if (latest.analysis?.analysisId !== expectedAnalysisId || latest.status !== 'ACTIVE')
              throw new StaleCard()
            if (!active.current || getCurrentUser()?.id !== userId) throw new AnalysisFailed()
          }
        }
        const review = await requestSearchCardAnalysis(payload).catch((error) => {
          throw new AnalysisFailed('입력 내용을 분석하지 못했어요.', { cause: error })
        })
        return { review }
      }

      const result = action === 'manual' ? await manualAnalysis.prepare(payload) : analysis
      if (!result) throw new AnalysisFailed()
      const existingCount = Math.max(initialPhotos.length, searchCard.imageUrls?.length ?? 0)
      const imageCount = Math.max(existingCount, photos.length)
      try {
        assertPhotoConsentSupport(result, imageCount, consent)
      } catch (error) {
        if (existingCount > 0)
          throw new PhotoConsentError(
            '현재 서버에서는 기존 사진의 분석 설정을 변경할 수 없어요. 잠시 후 다시 시도해 주세요.',
          )
        if (error instanceof Error) throw new PhotoConsentError(error.message, { cause: error })
        throw error
      }
      const revokeConsent = searchCard.photoAnalysisConsent === true && !consent
      const imageIds = await prepareImages()
      const discardRejected = uploads.submit()
      manualAnalysis.submit()
      try {
        const updated = await updateSearchCard(searchCard.id, {
          ...fields,
          material,
          analysisId: result.analysisId,
          photoAnalysisConsent: consent,
          expectedAnalysisId,
          ...((photosChanged || consent) && { imageIds }),
        })
        return {
          review: null,
          ...updated,
          expected: photosChanged ? imageIds : undefined,
          revokeConsent,
        }
      } catch (error) {
        // DELETE can remove an attached image. Leave uncertain writes to server-side orphan cleanup.
        const rejected =
          error instanceof ApiError && [400, 403, 404, 409].includes(error.status ?? 0)
        if (!rejected && revokeConsent) throw new UnconfirmedRevocation()
        if (photosChanged && !rejected) throw new UnconfirmedPhotoChange()
        if (rejected) discardRejected()
        if (error instanceof ApiError && error.status === 409 && expectedAnalysisId != null)
          throw new StaleCard()
        throw error
      }
    },
    onSuccess: async (result) => {
      if (getCurrentUser()?.id !== userId) return
      if (result.review) {
        if (active.current) setAnalysis(result.review)
        return
      }
      const { rematchScheduled, matchingStatus, expected } = result
      stopCandidateCheck(queryClient, searchCard.id)
      removeSearchCardCandidates(queryClient, searchCard.id)
      const key = ['search-card', searchCard.id]
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: key, exact: true }),
        queryClient.invalidateQueries({ queryKey: ['search-cards'] }),
        queryClient.invalidateQueries({ queryKey: ['home-summary'] }),
      ])
      if (getCurrentUser()?.id !== userId) return
      if (rematchScheduled || matchingStatus) {
        startCandidateCheck(queryClient, searchCard.id, matchingStatus)
      }
      if (!active.current) return
      const latest = queryClient.getQueryState<SearchCardDetail>(key)
      if (
        result.revokeConsent &&
        (latest?.status !== 'success' || latest.data?.photoAnalysisConsent !== false)
      ) {
        throw new UnconfirmedRevocation()
      }
      if (expected) {
        // Older servers may accept the edit while ignoring imageIds.
        const saved = latest?.data?.images
        if (
          latest?.status !== 'success' ||
          !saved ||
          saved.length !== expected.length ||
          saved.some(({ id }) => !expected.includes(id))
        )
          throw new UnconfirmedPhotoChange()
      }
      back(`/search-cards/${searchCard.id}`, state)
    },
    onError: (error) => {
      // Upload failure precedes PATCH, so the last review is still valid for a retry.
      if (active.current && !(error instanceof UploadFailed)) setAnalysis(null)
      if (
        (error instanceof UnconfirmedPhotoChange ||
          error instanceof UnconfirmedRevocation ||
          error instanceof StaleCard) &&
        getCurrentUser()?.id === userId
      ) {
        // Refetch when the actual card is opened, preserving the current draft.
        void queryClient.invalidateQueries({
          queryKey: ['search-card', searchCard.id],
          refetchType: 'none',
        })
      }
    },
  })

  const updateDraft = <Key extends keyof SearchCardDraft>(
    key: Key,
    value: SearchCardDraft[Key],
  ) => {
    if (updateMutation.isPending) return
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({
      ...current,
      [key]: '',
      ...((key === 'latitude' || key === 'longitude') && { location: '' }),
    }))
    updateMutation.reset()
  }

  function changeMaterial(value: string) {
    if (updateMutation.isPending) return
    setMaterial(value)
    setErrors((current) => ({ ...current, material: '' }))
    updateMutation.reset()
  }

  function changeConsent(value: boolean) {
    setConsent(value)
    setAnalysis(null)
    updateMutation.reset()
  }

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (updateMutation.isPending) return
    const basicResult = basicInfoSchema.safeParse(draft)
    const detailsResult = editableDetailsSchema.safeParse({
      material,
      featureDescription: draft.featureDescription,
    })
    const lostResult = lostInfoSchema.safeParse(draft)
    if (!basicResult.success || !detailsResult.success || !lostResult.success) {
      const form = event.currentTarget
      setErrors({
        ...(!basicResult.success ? issuesByField(basicResult.error) : {}),
        ...(!detailsResult.success ? issuesByField(detailsResult.error) : {}),
        ...(!lostResult.success ? issuesByField(lostResult.error) : {}),
      })
      requestAnimationFrame(() => {
        form.querySelector('.search-field-error')?.scrollIntoView?.({ block: 'center' })
      })
      return
    }

    setErrors({})
    const submitter = (event.nativeEvent as SubmitEvent).submitter
    const action = submitter?.getAttribute('value')
    updateMutation.mutate({
      ...buildUpdateRequest(draft, material),
      action: action === 'manual' || action === 'analyze' ? action : analysis ? 'save' : 'analyze',
    })
  }

  const fields = { draft, errors, updateDraft }
  const pending = updateMutation.isPending
  const primaryLabel = analysis ? '변경사항 저장' : 'AI 제안 확인'
  const pendingLabel = updateMutation.variables?.action === 'analyze' ? '분석 중…' : '저장 중…'

  return (
    <form className="search-card-edit-form" onSubmit={submit}>
      <div className="search-card-edit-intro">
        <h1>{searchCard.itemName}</h1>
        <p>
          {analysis
            ? '원하는 제안만 적용하거나 직접 수정한 뒤 저장해 주세요.'
            : '저장 전에 AI 제안을 확인할 수 있어요. 분석을 건너뛰어도 습득물 비교는 계속돼요.'}
        </p>
      </div>
      <fieldset className="search-location-fields" disabled={pending} aria-label="수색카드 정보">
        {analysis && (
          <div ref={reviewRef} tabIndex={-1} role="group" aria-label="분석 결과 검토">
            <AnalysisSuggestions
              key={analysis.analysisId}
              {...fields}
              analysis={analysis}
              material={material}
              onMaterialChange={changeMaterial}
              disabled={pending}
            />
          </div>
        )}
        <SearchSection title="기본 정보">
          <BasicFields {...fields} />
          <SearchInput
            label="재질 (선택)"
            value={material}
            error={errors.material}
            maxLength={100}
            onChange={changeMaterial}
          />
          <FeatureField {...fields} />
        </SearchSection>
        {!searchCard.images && searchCard.imageUrls?.length ? (
          <SearchSection title="사진">
            <p>기존 사진 정보를 불러올 수 없어 사진 변경은 잠시 사용할 수 없어요.</p>
          </SearchSection>
        ) : (
          <EditPhotos
            initial={initialPhotos}
            photos={photos}
            changed={photosChanged}
            disabled={pending}
            onChange={(next) => {
              setPhotos(next)
              changeConsent(false)
            }}
          />
        )}
        {photos.length > 0 && (
          <PhotoConsent checked={consent} onChange={changeConsent} disabled={pending} />
        )}
        {searchCard.photoAnalysisConsent === true && !consent && (
          <p className="photo-revoke-notice" role="status">
            저장하면 기존 사진 분석 동의가 철회돼요.
          </p>
        )}
        <SearchSection title="분실 날짜와 시간">
          <DateTimeFields {...fields} />
        </SearchSection>
        <SearchSection title="분실 장소">
          <PlaceFields {...fields} />
        </SearchSection>
      </fieldset>

      {updateMutation.isError && (
        <p className="search-submit-error" role="alert">
          {editErrorMessage(updateMutation.error)}
        </p>
      )}

      <div className="search-wizard-footer">
        <button className="search-primary-button" type="submit" disabled={pending}>
          {pending ? pendingLabel : primaryLabel}
        </button>
        <button
          className="search-secondary-button"
          type="submit"
          value={analysis ? 'analyze' : 'manual'}
          disabled={pending}
        >
          {analysis ? '다시 분석' : '분석 없이 저장'}
        </button>
        <BackLink
          className="search-secondary-button"
          state={state}
          to={`/search-cards/${searchCard.id}`}
        >
          취소
        </BackLink>
      </div>
    </form>
  )
}

function EditState({
  title,
  description,
  isRetrying = false,
  onRetry,
  listLink = false,
  detailId,
}: {
  title: string
  description: string
  isRetrying?: boolean
  onRetry?: () => void
  listLink?: boolean
  detailId?: number
}) {
  return (
    <div className="search-card-detail-state" role="alert">
      <CircleAlert aria-hidden="true" size={40} strokeWidth={1.7} />
      <strong>{title}</strong>
      <p>{description}</p>
      {onRetry && (
        <button type="button" disabled={isRetrying} onClick={onRetry}>
          {isRetrying ? '불러오는 중...' : '다시 시도'}
        </button>
      )}
      {listLink && (
        <Link viewTransition to="/search-cards">
          목록으로 돌아가기
        </Link>
      )}
      {detailId && (
        <Link viewTransition to={`/search-cards/${detailId}`}>
          상세로 돌아가기
        </Link>
      )}
    </div>
  )
}

function toDraft(searchCard: SearchCardDetail): SearchCardDraft {
  const timeMode = getTimeMode(searchCard.lostStartTime, searchCard.lostEndTime)
  return {
    category: toCategory(searchCard.category),
    itemName: searchCard.itemName,
    colors: searchCard.colors.join(', '),
    brand: searchCard.brand ?? '',
    featureDescription: searchCard.featureDescription ?? '',
    images: [],
    lostDate: searchCard.lostDate,
    timeMode,
    exactTime: timeMode === 'exact' ? toInputTime(searchCard.lostStartTime) : '',
    startTime: timeMode === 'approximate' ? toInputTime(searchCard.lostStartTime) : '',
    endTime: timeMode === 'approximate' ? toInputTime(searchCard.lostEndTime) : '',
    placeName: searchCard.lostLocation.placeName,
    address: searchCard.lostLocation.address,
    latitude: searchCard.lostLocation.latitude,
    longitude: searchCard.lostLocation.longitude,
    situation: searchCard.lostLocation.description ?? '',
  }
}

function buildUpdateRequest(draft: SearchCardDraft, material: string): EditValues {
  return {
    category: draft.category,
    itemName: draft.itemName.trim(),
    color: parseColors(draft.colors),
    brand: draft.brand.trim() || null,
    material: material.trim() || null,
    featureDescription: draft.featureDescription.trim(),
    lostDate: draft.lostDate,
    ...getLostTimes(draft),
    lostLocation: {
      placeName: draft.placeName.trim(),
      address: draft.address.trim(),
      latitude: draft.latitude,
      longitude: draft.longitude,
      description: draft.situation.trim() || null,
    },
  }
}

function getTimeMode(start: string | null, end: string | null): LostTimeMode {
  if (!start && !end) return 'unknown'
  if (start === end) return 'exact'
  return 'approximate'
}

function toInputTime(value: string | null) {
  return value?.slice(0, 5) ?? ''
}

function toCategory(value: string): SearchCardCategory | '' {
  return categoryOptions.some((option) => option.value === value)
    ? (value as SearchCardCategory)
    : ''
}
