import { skipToken, useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft, ChevronRight, ImagePlus, RefreshCw, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { ApiError } from '../api/apiError'
import { useBack } from '../app/router/useBack'
import { getCurrentUser } from '../features/auth/model/authSessionStore'
import {
  startCandidateCheck,
  useCheckingCandidates,
} from '../features/candidate/api/candidateCheck'
import { getMatchingNotice } from '../features/candidate/model/matchingStatus'
import {
  createSearchCard,
  getSearchCardAnalysis,
  requestManualSearchCardAnalysis,
  requestSearchCardAnalysis,
  type CreatedSearchCard,
  type CreateSearchCardRequest,
  type SearchCardAnalysis,
  type SearchCardAnalysisRequest,
  type SearchCardDetail,
} from '../features/searchCard/api/searchCardApi'
import { useDraftImages } from '../features/searchCard/api/useDraftImages'
import {
  getLostTimes,
  initialSearchCardDraft,
  parseColors,
  type SearchCardDraft,
} from '../features/searchCard/model/searchCardDraft'
import {
  isManualAnalysis,
  isTextAnalysis,
  formatAnalysisFeatures,
} from '../features/searchCard/model/searchCardAnalysis'
import {
  basicInfoSchema,
  editableDetailsSchema,
  issuesByField,
  lostInfoSchema,
  MAX_SEARCH_CARD_IMAGE_BYTES,
  MAX_SEARCH_CARD_IMAGES,
  photoFeatureSchema,
  SUPPORTED_SEARCH_CARD_IMAGE_TYPES,
} from '../features/searchCard/model/searchCardSchemas'
import {
  BasicFields,
  DateTimeFields,
  FeatureField,
  FieldError,
  PlaceFields,
  SearchInput,
  SearchSection,
  type SearchFieldsProps,
} from '../features/searchCard/components/SearchCardFields'

type FieldErrors = Record<string, string>

export function NewSearchCardPage() {
  const back = useBack()
  const queryClient = useQueryClient()
  const { state } = useLocation()
  const screen = useRef<HTMLElement>(null)
  const [{ step, direction }, setStage] = useState({ step: 1, direction: 'initial' })
  const [draft, setDraft] = useState<SearchCardDraft>(initialSearchCardDraft)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [analysis, setAnalysis] = useState<SearchCardAnalysis | null>(null)
  const uploads = useDraftImages(draft.images)
  const [imageIds, setImageIds] = useState<number[]>([])
  // An empty override means the user explicitly cleared the suggestion.
  const [materialOverride, setMaterialOverride] = useState<string | null>(null)
  const suggestedMaterial = analysis?.materials.length === 1 ? analysis.materials[0] : ''
  const material = materialOverride ?? suggestedMaterial
  const [createdCard, setCreatedCard] = useState<CreatedSearchCard | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isRefreshingAnalysis, setIsRefreshingAnalysis] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [unconfirmed, setUnconfirmed] = useState<{
    request: CreateSearchCardRequest
    duplicate: boolean
  } | null>(null)

  const updateDraft = <Key extends keyof SearchCardDraft>(
    key: Key,
    value: SearchCardDraft[Key],
  ) => {
    setDraft((current) => ({ ...current, [key]: value }))
    setErrors((current) => ({
      ...current,
      [key]: '',
      ...((key === 'latitude' || key === 'longitude') && { location: '' }),
    }))
  }

  const setStep = (next: number) => {
    setErrors({})
    setSubmitError('')
    setStage({ step: next, direction: next > step ? 'forward' : 'back' })
  }

  useLayoutEffect(() => {
    if (!screen.current || direction === 'initial') return
    screen.current.scrollTop = 0
    screen.current.querySelector('h1')?.focus({ preventScroll: true })
  }, [step, direction])

  const goBack = () => {
    if (step === 1) {
      back(state?.from === '/search-cards' ? '/search-cards' : '/home')
    } else {
      setStep(step - 1)
    }
  }

  const showErrors = (issues: FieldErrors) => {
    setErrors(issues)
    requestAnimationFrame(() => {
      screen.current?.querySelector('.search-field-error')?.scrollIntoView?.({ block: 'center' })
    })
  }

  const nextFromBasic = () => {
    const result = basicInfoSchema.safeParse(draft)
    if (!result.success) {
      showErrors(issuesByField(result.error))
      return
    }
    setStep(2)
  }

  const nextFromPhoto = () => {
    const result = photoFeatureSchema.safeParse(draft)
    if (!result.success) {
      showErrors(issuesByField(result.error))
      return
    }
    setStep(3)
  }

  const review = async (manual: boolean) => {
    // The review step also edits the draft, so going back can skip earlier validation.
    const basic = basicInfoSchema.safeParse(draft)
    if (!basic.success) {
      setStep(1)
      showErrors(issuesByField(basic.error))
      return
    }
    const photo = photoFeatureSchema.safeParse(draft)
    if (!photo.success) {
      setStep(2)
      showErrors(issuesByField(photo.error))
      return
    }
    const result = lostInfoSchema.safeParse(draft)
    if (!result.success) {
      showErrors(issuesByField(result.error))
      return
    }

    setErrors({})
    setSubmitError('')
    setIsSubmitting(true)
    let analyzing = false
    try {
      const ids = await uploads.prepare()
      analyzing = !manual
      const result = manual
        ? null
        : await requestSearchCardAnalysis(buildAnalysisPayload(draft, ids))
      setImageIds(ids)
      setAnalysis(result)
      setStep(4)
    } catch (error) {
      setSubmitError(
        analyzing
          ? getErrorMessage(error, '특징을 정리하지 못했어요.') +
              ' 분석 없이 직접 확인할 수도 있어요.'
          : getErrorMessage(error, '사진을 올리지 못했어요.') +
              ' 다시 시도하면 실패한 사진만 올려요.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const invalidateLists = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ['home-summary'] }),
      queryClient.invalidateQueries({ queryKey: ['search-cards'] }),
    ])

  const startSearch = async () => {
    if (unconfirmed?.duplicate) return
    setSubmitError('')
    const basic = basicInfoSchema.safeParse(draft)
    const details = editableDetailsSchema.safeParse({
      material,
      featureDescription: draft.featureDescription,
    })
    if (!basic.success || !details.success) {
      showErrors({
        ...(!basic.success ? issuesByField(basic.error) : {}),
        ...(!details.success ? issuesByField(details.error) : {}),
      })
      return
    }
    setIsSubmitting(true)
    const userId = getCurrentUser()?.id
    let request = unconfirmed?.request
    try {
      // The server uses the analysis ID to reject duplicate creates. Never issue a
      // fresh ID when the original request might already have committed.
      if (!request) {
        const payload = buildAnalysisPayload(draft, imageIds)
        const record = analysis ?? (await requestManualSearchCardAnalysis(payload))
        uploads.submit()
        request = {
          ...payload,
          analysisId: record.analysisId,
          material: details.data.material || null,
        }
      }
      const result = await createSearchCard(request)
      if (getCurrentUser()?.id !== userId) return
      if (!result.initialCandidateCount) {
        startCandidateCheck(queryClient, result.searchCardId, result.matchingStatus)
      }
      await invalidateLists()
      setCreatedCard(result)
      setStep(5)
    } catch (error) {
      if (getCurrentUser()?.id !== userId) return
      const status = error instanceof ApiError ? error.status : null
      const duplicate = status === 409
      if (request && (unconfirmed || !status || status === 408 || duplicate || status >= 500)) {
        setUnconfirmed({ request, duplicate })
        void invalidateLists()
        return
      }
      setSubmitError(getErrorMessage(error, '수색을 시작하지 못했어요.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const refreshAnalysis = async () => {
    if (!analysis) return
    setSubmitError('')
    setIsRefreshingAnalysis(true)
    try {
      setAnalysis(await getSearchCardAnalysis(analysis.analysisId))
    } catch (error) {
      setSubmitError(getErrorMessage(error, '분석 결과를 다시 불러오지 못했어요.'))
    } finally {
      setIsRefreshingAnalysis(false)
    }
  }

  const fields = { draft, errors, updateDraft }

  return (
    <main className="search-wizard-shell">
      <section className="search-wizard-screen" ref={screen}>
        {step < 5 && (
          <header className="search-wizard-header">
            <button
              type="button"
              onClick={goBack}
              aria-label="이전 단계"
              disabled={isSubmitting || isRefreshingAnalysis || !!unconfirmed}
            >
              <ChevronLeft size={27} aria-hidden="true" />
            </button>
            <strong>{step === 4 ? '수색카드 확인' : '수색카드 만들기'}</strong>
            {step <= 3 && (
              <>
                <span>{step} / 3</span>
                <div
                  className="search-step-progress"
                  role="progressbar"
                  aria-label="입력 단계"
                  aria-valuenow={step}
                  aria-valuemin={1}
                  aria-valuemax={3}
                >
                  <div style={{ transform: `scaleX(${step / 3})` }} />
                </div>
              </>
            )}
          </header>
        )}
        <div className="search-wizard-content" key={step} data-direction={direction}>
          {step === 1 && (
            <>
              <h1 tabIndex={-1}>어떤 물건을 잃어버렸나요?</h1>
              <div className="search-form">
                <BasicFields {...fields} />
              </div>
            </>
          )}
          {step === 2 && (
            <PhotoFeatureStep
              {...fields}
              onError={(message) => setErrors((current) => ({ ...current, images: message }))}
            />
          )}
          {step === 3 && (
            <>
              <h1 tabIndex={-1}>언제, 어디에서 잃어버렸나요?</h1>
              <fieldset className="search-location-fields" disabled={isSubmitting}>
                <SearchSection title="분실 날짜와 시간">
                  <DateTimeFields {...fields} />
                </SearchSection>
                <SearchSection title="분실 장소">
                  <PlaceFields {...fields} />
                </SearchSection>
              </fieldset>
            </>
          )}
          {step === 4 && (
            <AnalysisStep
              {...fields}
              analysis={analysis && !isManualAnalysis(analysis) ? analysis : null}
              material={material}
              onMaterialChange={(value) => {
                setMaterialOverride(value)
                setErrors((current) => ({ ...current, material: '' }))
              }}
              locked={!!unconfirmed}
              isSubmitting={isSubmitting}
              isRefreshing={isRefreshingAnalysis}
              onRefresh={refreshAnalysis}
            />
          )}
          {step === 5 && createdCard && <SearchStartedStep card={createdCard} />}
        </div>
        {step < 5 && (
          <div className="search-wizard-footer">
            {submitError ? (
              <p className="search-submit-error" role="alert">
                {submitError}
              </p>
            ) : (
              step === 3 && (
                <p className="search-note">
                  ‘입력 내용 확인하기’를 누르면 글을 분석해 특징을 정리해요.
                </p>
              )
            )}
            {step < 3 && (
              <button
                className="search-primary-button"
                type="button"
                onClick={step === 1 ? nextFromBasic : nextFromPhoto}
              >
                다음
              </button>
            )}
            {step === 3 && (
              <>
                <button
                  className="search-primary-button"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => review(false)}
                >
                  {isSubmitting ? '입력 내용을 확인하고 있어요…' : '입력 내용 확인하기'}
                </button>
                <button
                  className="search-secondary-button"
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => review(true)}
                >
                  분석 없이 직접 확인
                </button>
              </>
            )}
            {step === 4 && unconfirmed && (
              <>
                <p className="search-submit-error" role="alert">
                  이미 등록되었을 수 있어요. 내 수색카드에서 먼저 확인해 주세요.
                </p>
                <Link viewTransition replace className="search-primary-button" to="/search-cards">
                  내 수색카드 확인
                </Link>
                {!unconfirmed.duplicate && (
                  <button
                    className="search-secondary-button"
                    type="button"
                    disabled={isSubmitting}
                    onClick={startSearch}
                  >
                    {isSubmitting ? '다시 시도하고 있어요…' : '같은 내용으로 다시 시도'}
                  </button>
                )}
              </>
            )}
            {step === 4 && !unconfirmed && (
              <>
                <button
                  className="search-primary-button"
                  type="button"
                  disabled={isSubmitting || isRefreshingAnalysis}
                  onClick={startSearch}
                >
                  {isSubmitting ? '수색을 시작하고 있어요…' : '이 내용으로 수색 시작'}
                </button>
                <button
                  className="search-secondary-button"
                  type="button"
                  disabled={isSubmitting || isRefreshingAnalysis}
                  onClick={() => setStep(2)}
                >
                  사진·분실 정보 수정
                </button>
              </>
            )}
          </div>
        )}
      </section>
    </main>
  )
}

function PhotoFeatureStep({
  draft,
  errors,
  updateDraft,
  onError,
}: SearchFieldsProps & { onError: (message: string) => void }) {
  const addImages = (files: FileList | null) => {
    if (!files) return
    const selectedFiles = Array.from(files)
    const hasUnsupportedFile = selectedFiles.some(
      (file) =>
        !SUPPORTED_SEARCH_CARD_IMAGE_TYPES.includes(
          file.type as (typeof SUPPORTED_SEARCH_CARD_IMAGE_TYPES)[number],
        ),
    )
    if (hasUnsupportedFile) {
      onError('JPG, PNG, WebP 사진만 올릴 수 있어요.')
      return
    }
    if (selectedFiles.some((file) => file.size > MAX_SEARCH_CARD_IMAGE_BYTES)) {
      onError('사진 한 장은 10MB 이하여야 해요.')
      return
    }
    if (draft.images.length + selectedFiles.length > MAX_SEARCH_CARD_IMAGES) {
      onError('사진은 최대 5장까지 올릴 수 있어요.')
      return
    }
    const additions = selectedFiles.map((file) => ({ file, imageType: 'ACTUAL' as const }))
    updateDraft('images', [...draft.images, ...additions])
  }

  return (
    <>
      <h1 tabIndex={-1}>눈에 띄는 특징이 있었나요?</h1>
      <div className="search-form">
        <label className="search-upload">
          <input
            type="file"
            accept={SUPPORTED_SEARCH_CARD_IMAGE_TYPES.join(',')}
            multiple
            onChange={(event) => {
              addImages(event.target.files)
              event.target.value = ''
            }}
          />
          <ImagePlus size={31} strokeWidth={1.8} aria-hidden="true" />
          <strong>사진 추가 (선택)</strong>
          <small>JPG, PNG, WebP · 장당 10MB · 최대 5장</small>
        </label>
        <FieldError message={errors.images} />
        {draft.images.length > 0 && (
          <ul className="search-image-list">
            {draft.images.map((image, index) => (
              <li key={`${image.file.name}-${index}`}>
                <PhotoPreview file={image.file} />
                <span>
                  <strong>{image.file.name}</strong>
                  <small>{formatFileSize(image.file.size)}</small>
                </span>
                <select
                  aria-label={`${image.file.name} 사진 종류`}
                  value={image.imageType}
                  onChange={(event) =>
                    updateDraft(
                      'images',
                      draft.images.map((item, itemIndex) =>
                        itemIndex === index
                          ? { ...item, imageType: event.target.value as 'ACTUAL' | 'REFERENCE' }
                          : item,
                      ),
                    )
                  }
                >
                  <option value="ACTUAL">실제 사진</option>
                  <option value="REFERENCE">참고 사진</option>
                </select>
                <button
                  type="button"
                  aria-label={`${image.file.name} 삭제`}
                  onClick={() =>
                    updateDraft(
                      'images',
                      draft.images.filter((_, itemIndex) => itemIndex !== index),
                    )
                  }
                >
                  <X size={18} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <FeatureField draft={draft} errors={errors} updateDraft={updateDraft} />
      </div>
    </>
  )
}

function PhotoPreview({ file }: { file: File }) {
  const preview = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!preview.current || !URL.createObjectURL) return
    const url = URL.createObjectURL(file)
    preview.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img ref={preview} alt="" />
}

function AnalysisStep({
  draft,
  errors,
  updateDraft,
  analysis,
  material,
  onMaterialChange,
  locked,
  isSubmitting,
  isRefreshing,
  onRefresh,
}: SearchFieldsProps & {
  analysis: SearchCardAnalysis | null
  material: string
  onMaterialChange: (value: string) => void
  locked: boolean
  isSubmitting: boolean
  isRefreshing: boolean
  onRefresh: () => void
}) {
  const fields = { draft, errors, updateDraft }
  const textOnly = analysis && isTextAnalysis(analysis)
  return (
    <>
      <h1 tabIndex={-1}>
        {locked
          ? '등록 여부를 확인해 주세요.'
          : analysis
            ? '특징을 정리했어요.'
            : '입력 내용을 확인해 주세요.'}
      </h1>
      <p className="search-review-note">
        {locked
          ? '중복 등록을 막기 위해 처음 보낸 내용을 유지하고 있어요.'
          : !analysis
            ? '직접 입력한 내용으로 등록해요. 등록 후에는 경찰 습득물과 자동으로 비교해요.'
            : textOnly && draft.images.length > 0
              ? '사진은 첨부만 하고 입력한 글만 분석했어요. 아래 내용을 바로 수정할 수 있어요.'
              : '수색카드에 저장할 내용을 확인하고 바로 수정할 수 있어요.'}
      </p>
      <fieldset className="search-form search-review-fields" disabled={locked || isSubmitting}>
        <BasicFields {...fields} />
        <SearchInput
          label="재질 (선택)"
          value={material}
          error={errors.material}
          maxLength={100}
          hint={
            analysis?.materials.length === 1 && material === analysis.materials[0]
              ? '분석에서 제안한 재질이에요.'
              : undefined
          }
          placeholder="예) 가죽"
          onChange={onMaterialChange}
        />
        {analysis && analysis.materials.length > 1 && (
          <div className="search-materials">
            <span>추천 재질</span>
            {analysis.materials.map((suggestion) => (
              <button
                key={suggestion}
                type="button"
                onClick={() => onMaterialChange(suggestion)}
                aria-pressed={material === suggestion}
              >
                {suggestion}
              </button>
            ))}
          </div>
        )}
        <FeatureField {...fields} />
      </fieldset>
      <p className="search-review-location">
        {draft.lostDate} {formatLostTime(draft)} · {draft.placeName}
      </p>
      {analysis && (
        <section className="search-analysis-section">
          <details>
            <summary>원래 분석 결과 보기</summary>
            <div className="search-analysis-heading">
              <h2>{textOnly ? '입력한 글 분석' : '분석 결과'}</h2>
              <button
                type="button"
                disabled={locked || isSubmitting || isRefreshing}
                onClick={onRefresh}
                aria-label="최신 분석 결과 불러오기"
              >
                <RefreshCw size={16} aria-hidden="true" />
                {isRefreshing ? '불러오는 중…' : '새로고침'}
              </button>
            </div>
            <dl aria-live="polite">
              <div>
                <dt>종류</dt>
                <dd>{analysis.itemName}</dd>
              </div>
              <div>
                <dt>색상</dt>
                <dd>{analysis.colors.join(' · ') || '정보 없음'}</dd>
              </div>
              <div>
                <dt>제안 재질</dt>
                <dd>{analysis.materials.join(' · ') || '정보 없음'}</dd>
              </div>
              <div>
                <dt>특징</dt>
                <dd>{formatAnalysisFeatures(analysis) || '입력된 특징 없음'}</dd>
              </div>
            </dl>
          </details>
        </section>
      )}
      <p className="search-disclaimer">
        적합도는 물건이 얼마나 비슷한지 보여주는 참고 점수예요. 소유권은 보관기관에서 최종 확인해요.
      </p>
    </>
  )
}

function SearchStartedStep({ card }: { card: CreatedSearchCard }) {
  const checking = useCheckingCandidates(card.searchCardId)
  const detail = useQuery<SearchCardDetail>({
    queryKey: ['search-card', card.searchCardId],
    queryFn: skipToken,
  })
  const count = detail.data?.candidateCount ?? card.initialCandidateCount
  const notice = getMatchingNotice(detail.data?.matchingStatus ?? card.matchingStatus, count)
  return (
    <div className="search-complete">
      <span aria-hidden="true">
        <Check size={44} strokeWidth={2.8} />
      </span>
      <h1 tabIndex={-1}>수색카드를 등록했어요.</h1>
      <p role="status">
        {notice
          ? notice.title + ' ' + notice.description
          : count > 0
            ? '등록한 물건과 비슷한 경찰 습득물 후보가 있어요.'
            : checking
              ? '경찰 습득물 중 비슷한 후보가 있는지 확인하고 있어요.'
              : '새로운 후보가 생기면 내 수색에서 확인할 수 있어요.'}
      </p>
      <Link
        viewTransition
        replace
        className="search-primary-button"
        to={`/search-cards/${card.searchCardId}${count > 0 ? '/candidates' : ''}`}
      >
        {count > 0 ? `현재 확인할 후보 ${count}개` : '등록한 수색카드 보기'}
        <ChevronRight size={18} aria-hidden="true" />
      </Link>
      <Link viewTransition replace className="search-secondary-button" to="/home">
        홈으로 돌아가기
      </Link>
    </div>
  )
}

function buildAnalysisPayload(
  draft: SearchCardDraft,
  imageIds: number[],
): SearchCardAnalysisRequest {
  return {
    category: draft.category,
    itemName: draft.itemName.trim(),
    color: parseColors(draft.colors),
    brand: draft.brand.trim() || null,
    featureDescription: draft.featureDescription.trim(),
    imageIds,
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

function formatLostTime(draft: SearchCardDraft) {
  if (draft.timeMode === 'exact') return draft.exactTime
  if (draft.timeMode === 'approximate') return `${draft.startTime}~${draft.endTime}`
  return '시간 미상'
}

function formatFileSize(size: number) {
  return size < 1024 * 1024 ? `${Math.ceil(size / 1024)}KB` : `${(size / 1024 / 1024).toFixed(1)}MB`
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}
