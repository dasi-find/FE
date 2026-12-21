import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronLeft, ChevronRight, ImagePlus, RefreshCw, Sparkles, X } from 'lucide-react'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'

import { useBack } from '../app/router/useBack'
import {
  createSearchCard,
  deleteSearchCardImage,
  getSearchCardAnalysis,
  requestSearchCardAnalysis,
  uploadSearchCardImage,
  type CreatedSearchCard,
  type SearchCardAnalysis,
  type SearchCardAnalysisRequest,
} from '../features/searchCard/api/searchCardApi'
import {
  getLostTimes,
  initialSearchCardDraft,
  parseColors,
  type SearchCardDraft,
} from '../features/searchCard/model/searchCardDraft'
import {
  basicInfoSchema,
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
  const [uploadedImageIds, setUploadedImageIds] = useState<number[]>([])
  const [createdCard, setCreatedCard] = useState<CreatedSearchCard | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isRefreshingAnalysis, setIsRefreshingAnalysis] = useState(false)
  const [submitError, setSubmitError] = useState('')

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

  const analyze = async () => {
    const result = lostInfoSchema.safeParse(draft)
    if (!result.success) {
      showErrors(issuesByField(result.error))
      return
    }

    setErrors({})
    setSubmitError('')
    setIsSubmitting(true)
    let pendingImageIds: number[] = []
    try {
      const uploadResults = await Promise.allSettled(
        draft.images.map(({ file, imageType }) => uploadSearchCardImage(file, imageType)),
      )
      pendingImageIds = uploadResults.flatMap((uploadResult) =>
        uploadResult.status === 'fulfilled' ? [uploadResult.value.imageId] : [],
      )
      const failedUpload = uploadResults.find(
        (uploadResult): uploadResult is PromiseRejectedResult => uploadResult.status === 'rejected',
      )
      if (failedUpload) throw failedUpload.reason

      const nextAnalysis = await requestSearchCardAnalysis(
        buildAnalysisPayload(draft, pendingImageIds),
      )
      setUploadedImageIds(pendingImageIds)
      setAnalysis(nextAnalysis)
      setStep(4)
    } catch (error) {
      await Promise.allSettled(pendingImageIds.map((imageId) => deleteSearchCardImage(imageId)))
      setSubmitError(getErrorMessage(error, 'AI 분석을 시작하지 못했어요.'))
    } finally {
      setIsSubmitting(false)
    }
  }

  const startSearch = async () => {
    if (!analysis) return
    setSubmitError('')
    setIsSubmitting(true)
    try {
      const result = await createSearchCard({
        ...buildAnalysisPayload(draft, uploadedImageIds),
        analysisId: analysis.analysisId,
        material: analysis.materials[0] ?? null,
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['home-summary'] }),
        queryClient.invalidateQueries({ queryKey: ['search-cards'] }),
      ])
      setCreatedCard(result)
      setStep(5)
    } catch (error) {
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
              disabled={isSubmitting || isRefreshingAnalysis}
            >
              <ChevronLeft size={27} aria-hidden="true" />
            </button>
            <strong>{step === 4 ? 'AI 분석 확인' : '수색카드 만들기'}</strong>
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
              <SearchSection title="분실 날짜와 시간">
                <DateTimeFields {...fields} />
              </SearchSection>
              <SearchSection title="분실 장소">
                <PlaceFields {...fields} />
              </SearchSection>
            </>
          )}
          {step === 4 && analysis && (
            <AnalysisStep
              draft={draft}
              analysis={analysis}
              isSubmitting={isSubmitting}
              isRefreshing={isRefreshingAnalysis}
              onRefresh={refreshAnalysis}
            />
          )}
          {step === 5 && createdCard && <SearchStartedStep card={createdCard} />}
          {submitError && (
            <p className="search-submit-error" role="alert">
              {submitError}
            </p>
          )}
        </div>
        {step < 5 && (
          <div className="search-wizard-footer">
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
              <button
                className="search-primary-button"
                type="button"
                disabled={isSubmitting}
                onClick={analyze}
              >
                <Sparkles size={19} aria-hidden="true" />
                {isSubmitting ? '분석을 준비하고 있어요…' : 'AI로 분석하기'}
              </button>
            )}
            {step === 4 && (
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
                  onClick={() => setStep(1)}
                >
                  입력 내용 수정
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
  analysis,
  isSubmitting,
  isRefreshing,
  onRefresh,
}: {
  draft: SearchCardDraft
  analysis: SearchCardAnalysis
  isSubmitting: boolean
  isRefreshing: boolean
  onRefresh: () => void
}) {
  return (
    <>
      <h1 tabIndex={-1}>특징을 정리했어요.</h1>
      <section className="search-analysis-section">
        <div className="search-analysis-heading">
          <h2>분석 결과</h2>
          <button
            type="button"
            disabled={isSubmitting || isRefreshing}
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
            <dd>{analysis.colors.join(' · ') || parseColors(draft.colors).join(' · ')}</dd>
          </div>
          <div>
            <dt>특징</dt>
            <dd>
              {analysis.features.join(' · ') || draft.featureDescription || '입력된 특징 없음'}
            </dd>
          </div>
          <div>
            <dt>분실 정보</dt>
            <dd>
              {draft.lostDate} {formatLostTime(draft)} · {draft.placeName}
            </dd>
          </div>
        </dl>
      </section>
      <p className="search-disclaimer">
        적합도는 물건이 얼마나 비슷한지 보여주는 참고 점수예요. 소유권은 보관기관에서 최종 확인해요.
      </p>
    </>
  )
}

function SearchStartedStep({ card }: { card: CreatedSearchCard }) {
  return (
    <div className="search-complete">
      <span aria-hidden="true">
        <Check size={44} strokeWidth={2.8} />
      </span>
      <h1 tabIndex={-1}>수색을 시작했어요.</h1>
      <p>앞으로 30일 동안 새로 등록되는 습득물과 비교할게요.</p>
      {card.initialCandidateCount > 0 ? (
        <Link
          viewTransition
          replace
          className="search-complete-candidates"
          to={`/search-cards/${card.searchCardId}/candidates`}
        >
          현재 확인할 후보 {card.initialCandidateCount}개
          <ChevronRight size={18} aria-hidden="true" />
        </Link>
      ) : (
        <small>현재 확인할 후보 0개</small>
      )}
      <Link viewTransition replace className="search-primary-button" to="/home">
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
