import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Check, LoaderCircle } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useLocation, useParams } from 'react-router-dom'

import {
  getCandidateDetail,
  markCandidateViewed,
  submitCandidateFeedback,
  type CandidateDetail,
  type CandidateFeedbackValue,
} from '../features/candidate/api/candidateApi'
import {
  CandidateHeader,
  CandidateImage,
  CandidateScore,
  CandidateScoreNotice,
  CandidateState,
} from '../features/candidate/components/CandidatePresentation'

const feedbackOptions: Array<{
  value: CandidateFeedbackValue
  label: string
  description: string
}> = [
  {
    value: 'VERY_SIMILAR',
    label: '많이 비슷해요',
    description: '목록에 ‘많이 비슷함’으로 표시해요.',
  },
  { value: 'UNSURE', label: '잘 모르겠어요', description: '목록에 ‘확인 필요’로 표시해요.' },
  {
    value: 'NOT_MINE',
    label: '제 물건이 아니에요',
    description: '목록에서 제외하고 이 후보의 알림을 꺼요.',
  },
]

export function CandidateDetailPage() {
  const queryClient = useQueryClient()
  const { candidateId } = useParams()
  const { state } = useLocation()
  const parsedCandidateId = Number(candidateId)
  const isValidId = Number.isSafeInteger(parsedCandidateId) && parsedCandidateId > 0
  const candidateQuery = useQuery({
    queryKey: ['candidate', parsedCandidateId],
    queryFn: () => getCandidateDetail(parsedCandidateId),
    enabled: isValidId,
  })
  const candidate = candidateQuery.data
  const searchCardId = candidate?.searchCardId
  const from = state?.from
  const backTo =
    from === '/notifications' ||
    from === '/home' ||
    (typeof from === 'string' && /^\/search-cards\/\d+\/candidates$/.test(from))
      ? from
      : searchCardId
        ? `/search-cards/${searchCardId}/candidates`
        : '/home'

  const feedbackMutation = useMutation({
    mutationFn: (feedback: CandidateFeedbackValue) =>
      submitCandidateFeedback(parsedCandidateId, feedback),
    onSuccess: async (result) => {
      queryClient.setQueryData<CandidateDetail>(['candidate', parsedCandidateId], (current) =>
        current
          ? { ...current, feedback: result.feedback, isExcluded: result.isExcluded }
          : current,
      )
      if (!searchCardId) return
      await refreshCandidateSummaries(queryClient, searchCardId)
    },
  })

  useEffect(() => {
    if (!searchCardId) return
    void markCandidateViewed(parsedCandidateId)
      .then(() => refreshCandidateSummaries(queryClient, searchCardId))
      .catch(() => undefined)
  }, [searchCardId, parsedCandidateId, queryClient])

  return (
    <main className="candidate-shell">
      <section className="candidate-screen">
        <CandidateHeader backTo={backTo} returnTo={state?.listBackTo} title="후보 상세" />
        <div className="candidate-page-content candidate-detail-content">
          {!isValidId && (
            <CandidateState
              title="잘못된 후보예요."
              description="후보 목록에서 다시 선택해 주세요."
            />
          )}
          {isValidId && candidateQuery.isPending && (
            <div
              className="candidate-detail-loading"
              aria-label="후보 상세를 불러오는 중"
              aria-busy="true"
            />
          )}
          {candidateQuery.isError && (
            <CandidateState
              title="후보 정보를 불러오지 못했어요."
              description={getErrorMessage(candidateQuery.error)}
              actionLabel={candidateQuery.isFetching ? '불러오는 중…' : '다시 시도'}
              onAction={() => candidateQuery.refetch()}
              disabled={candidateQuery.isFetching}
            />
          )}
          {candidate && (
            <>
              <div className="candidate-detail-hero">
                <CandidateImage
                  imageUrl={candidate.policeItem.imageUrl}
                  itemName={candidate.policeItem.itemName}
                />
                <div>
                  {candidate.isExcluded ? (
                    <span className="candidate-excluded-badge">제외한 후보</span>
                  ) : (
                    candidate.rank != null && (
                      <span className="candidate-rank">추천 {candidate.rank}위</span>
                    )
                  )}
                  <h1>{candidate.policeItem.itemName}</h1>
                </div>
                <CandidateScore score={candidate.totalScore} />
              </div>
              <CandidateScoreNotice />

              <DetailSection title="습득물 정보">
                <dl className="candidate-info-grid">
                  <InfoRow label="습득일" value={formatDate(candidate.policeItem.foundDate)} />
                  <InfoRow label="색상" value={candidate.policeItem.color || '정보 없음'} />
                  {candidate.policeItem.foundPlace && (
                    <InfoRow label="습득 장소" value={candidate.policeItem.foundPlace} />
                  )}
                  <InfoRow
                    label="보관기관"
                    value={candidate.policeItem.storagePlace || '정보 없음'}
                  />
                  {candidate.policeItem.description && (
                    <InfoRow label="설명" value={candidate.policeItem.description} />
                  )}
                  <InfoRow label="관리번호" value={candidate.policeItem.policeManagementNo} />
                </dl>
                <a
                  className="candidate-original-link"
                  href={
                    candidate.policeItem.originalUrl ||
                    'https://minwon24.police.go.kr/cvlcpt/cvlcptAply.do?cvlcptId=MW-201'
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  {candidate.policeItem.originalUrl
                    ? '경찰민원24에서 원문 확인'
                    : '경찰민원24에서 습득물 검색'}
                  <ArrowUpRight size={19} aria-hidden="true" />
                </a>
              </DetailSection>

              {candidate.reasons.length > 0 && (
                <DetailSection title="추천 근거">
                  <ol className="candidate-reason-list">
                    {candidate.reasons.map((reason, index) => (
                      <li key={`${reason}-${index}`}>{reason}</li>
                    ))}
                  </ol>
                </DetailSection>
              )}

              <DetailSection title="항목별 비교 점수">
                <div className="candidate-score-list">
                  {getScoreRows(candidate.scores).map(([label, score]) => (
                    <ScoreBar key={label} label={label} score={score} />
                  ))}
                </div>
              </DetailSection>

              <DetailSection title="이 후보는 어떤가요?">
                <div className="candidate-feedback-options">
                  {feedbackOptions.map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      aria-pressed={candidate.feedback === option.value}
                      disabled={feedbackMutation.isPending}
                      onClick={() => feedbackMutation.mutate(option.value)}
                    >
                      <span aria-hidden="true">
                        {feedbackMutation.isPending &&
                        feedbackMutation.variables === option.value ? (
                          <LoaderCircle size={20} />
                        ) : (
                          candidate.feedback === option.value && <Check size={16} strokeWidth={3} />
                        )}
                      </span>
                      <strong>{option.label}</strong>
                      <small>{option.description}</small>
                    </button>
                  ))}
                </div>
                {feedbackMutation.isPending && (
                  <p className="candidate-feedback-message" role="status">
                    피드백을 저장하고 있어요…
                  </p>
                )}
                {feedbackMutation.isError && (
                  <p className="candidate-feedback-message is-error" role="alert">
                    피드백을 저장하지 못했어요. 다시 선택해 주세요.
                  </p>
                )}
                {feedbackMutation.isSuccess && (
                  <p className="candidate-feedback-message" role="status">
                    피드백을 저장했어요.
                  </p>
                )}
              </DetailSection>
            </>
          )}
        </div>
      </section>
    </main>
  )
}

function refreshCandidateSummaries(queryClient: QueryClient, searchCardId: number) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['home-summary'] }),
    queryClient.invalidateQueries({ queryKey: ['candidates', searchCardId] }),
    queryClient.invalidateQueries({ queryKey: ['search-cards'] }),
    queryClient.invalidateQueries({ queryKey: ['search-card', searchCardId] }),
  ])
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="candidate-detail-section">
      <h2>{title}</h2>
      <div className="candidate-detail-group">{children}</div>
    </section>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function getScoreRows(scores: CandidateDetail['scores']): [string, number | null][] {
  if ('dateScore' in scores) {
    const points = (value: number | null) => (value == null ? null : value * 100)
    return [
      ['이미지', points(scores.imageScore)],
      ['특징 설명', points(scores.textScore)],
      ['이미지와 설명', points(scores.imageTextScore)],
      ['색상·속성', points(scores.attributeScore)],
      ['분실·습득 시점', points(scores.dateScore)],
      ['위치', points(scores.locationScore)],
    ]
  }
  return [
    ['이미지', scores.imageScore],
    ['특징 설명', scores.textScore],
    ['색상·속성', scores.attributeScore],
    ['분실·습득 시점', scores.timeScore],
    ['보관기관 근접도', scores.stationProximityScore],
  ]
}

function ScoreBar({ label, score }: { label: string; score: number | null }) {
  return (
    <div className="candidate-score-bar">
      <span>{label}</span>
      <strong>{score == null ? '정보 없음' : `${Math.round(score)}점`}</strong>
      {score != null && <progress aria-hidden="true" max={100} value={score} />}
    </div>
  )
}

function formatDate(date: string | null) {
  if (!date) return '정보 없음'
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  return `${year}년 ${month}월 ${day}일`
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.'
}
