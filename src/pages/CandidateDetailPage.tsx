import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { ArrowUpRight, Check, LoaderCircle, Undo2 } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { useLocation, useParams } from 'react-router-dom'

import { getCurrentUser } from '../features/auth/model/authSessionStore'
import {
  clearCandidateFeedback,
  getCandidateDetail,
  markCandidateViewed,
  submitCandidateFeedback,
  type CandidateFeedback,
  type CandidateFeedbackValue,
} from '../features/candidate/api/candidateApi'
import {
  isCandidateUnavailable,
  parseCandidateRouteId,
} from '../features/candidate/model/candidateAccess'
import { UnavailableCandidate } from '../features/candidate/components/UnavailableCandidate'
import { updateFeedbackCache } from '../features/candidate/api/candidateCache'
import { CandidateEvidencePanel } from '../features/candidate/components/CandidateEvidencePanel'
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
    description: '목록에서 제외해요. 복원해도 이 후보는 다시 알리지 않아요.',
  },
]

export function CandidateDetailPage() {
  const { candidateId } = useParams()
  return (
    <CandidateScreen key={candidateId} parsedCandidateId={parseCandidateRouteId(candidateId)} />
  )
}

function CandidateScreen({ parsedCandidateId }: { parsedCandidateId: number }) {
  const queryClient = useQueryClient()
  const { state } = useLocation()
  const isValidId = Number.isSafeInteger(parsedCandidateId)
  const candidateQuery = useQuery({
    queryKey: ['candidate', parsedCandidateId],
    queryFn: () => getCandidateDetail(parsedCandidateId),
    enabled: isValidId,
    // The home screen may have prefetched this candidate before custody ended.
    refetchOnMount: 'always',
    retry: false,
  })
  const { data, error } = candidateQuery
  const searchCardId = data?.searchCardId
  const userId = getCurrentUser()?.id
  const view = useMutation({
    mutationFn: () => markCandidateViewed(parsedCandidateId),
    onSuccess: () => {
      if (searchCardId && getCurrentUser()?.id === userId)
        return refreshCandidateSummaries(queryClient, searchCardId)
    },
  })
  const { mutate: markViewed, isIdle } = view
  const verified = candidateQuery.isFetchedAfterMount && candidateQuery.isSuccess
  useEffect(() => {
    if (verified && isIdle && searchCardId) markViewed()
  }, [verified, isIdle, markViewed, searchCardId])

  const feedbackMutation = useMutation({
    mutationFn: ({ feedback }: { feedback: CandidateFeedback; wasExcluded: boolean }) =>
      feedback === null
        ? clearCandidateFeedback(parsedCandidateId)
        : submitCandidateFeedback(parsedCandidateId, feedback),
    onSuccess: async (result, { wasExcluded }) => {
      if (!searchCardId || getCurrentUser()?.id !== userId) return
      // Discard pending reads from before the write, including the filtered list.
      await Promise.all([
        queryClient.cancelQueries({ queryKey: ['candidate', result.candidateId] }),
        queryClient.cancelQueries({ queryKey: ['candidates', searchCardId] }),
      ])
      if (getCurrentUser()?.id !== userId) return
      await Promise.all([
        refreshCandidateSummaries(queryClient, searchCardId),
        updateFeedbackCache(queryClient, searchCardId, result, wasExcluded),
      ])
    },
  })
  const clearing = feedbackMutation.variables?.feedback === null
  const restored =
    feedbackMutation.variables?.wasExcluded && feedbackMutation.data?.isExcluded === false

  const unavailable = [error, view.error, feedbackMutation.error].find(isCandidateUnavailable)
  const candidate = !unavailable && (verified || !isIdle) ? data : undefined
  const from = state?.from
  const listMatch =
    typeof from === 'string'
      ? /^\/search-cards\/([1-9]\d*)\/candidates(?:\?includeExcluded=true)?$/.exec(from)
      : null
  const backTo =
    from === '/notifications' || from === '/home' || (listMatch && !unavailable && isValidId)
      ? from
      : candidate
        ? '/search-cards/' + candidate.searchCardId + '/candidates'
        : '/search-cards'

  const reopen = async () => {
    await candidateQuery.refetch()
    view.reset()
    feedbackMutation.reset()
  }

  return (
    <main className="candidate-shell">
      <section className="candidate-screen">
        <CandidateHeader backTo={backTo} returnTo={state?.listBackTo} title="후보 상세" />
        <div className="candidate-page-content candidate-detail-content">
          {(!isValidId || unavailable) && (
            <UnavailableCandidate
              key={candidateQuery.errorUpdateCount}
              candidateId={parsedCandidateId}
              status={unavailable?.status}
              cachedCardId={searchCardId ?? parseCandidateRouteId(listMatch?.[1])}
              onReopen={reopen}
              reopening={candidateQuery.isFetching}
            />
          )}
          {isValidId && !unavailable && !candidate && !candidateQuery.isError && (
            <div
              className="candidate-detail-loading"
              aria-label="후보 상세를 불러오는 중"
              aria-busy="true"
            />
          )}
          {candidateQuery.isError && !unavailable && !candidate && (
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
              {candidateQuery.isRefetchError && (
                <div className="candidate-refresh-error" role="alert">
                  최신 후보 정보를 불러오지 못했어요.
                  <button
                    type="button"
                    onClick={() => candidateQuery.refetch()}
                    disabled={candidateQuery.isFetching}
                  >
                    다시 시도
                  </button>
                </div>
              )}
              <CandidateEvidencePanel candidate={candidate} />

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

              <DetailSection title="이 후보는 어떤가요?">
                <div className="candidate-feedback-options">
                  {feedbackOptions.map((option) => (
                    <button
                      type="button"
                      key={option.value}
                      aria-pressed={candidate.feedback === option.value}
                      disabled={feedbackMutation.isPending || candidate.feedback === option.value}
                      onClick={() =>
                        feedbackMutation.mutate({
                          feedback: option.value,
                          wasExcluded: candidate.isExcluded,
                        })
                      }
                    >
                      <span aria-hidden="true">
                        {feedbackMutation.isPending &&
                        feedbackMutation.variables?.feedback === option.value ? (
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
                {candidate.feedback !== null && (
                  <button
                    className="candidate-feedback-clear"
                    type="button"
                    disabled={feedbackMutation.isPending}
                    onClick={() =>
                      feedbackMutation.mutate({ feedback: null, wasExcluded: candidate.isExcluded })
                    }
                  >
                    <Undo2 size={17} aria-hidden="true" />
                    {candidate.isExcluded ? '제외 취소' : '피드백 취소'}
                  </button>
                )}
                {feedbackMutation.isPending && (
                  <p className="candidate-feedback-message" role="status">
                    {clearing ? '피드백을 취소하고 있어요…' : '피드백을 저장하고 있어요…'}
                  </p>
                )}
                {feedbackMutation.isError && (
                  <p className="candidate-feedback-message is-error" role="alert">
                    {clearing
                      ? '피드백을 취소하지 못했어요. 다시 시도해 주세요.'
                      : '피드백을 저장하지 못했어요. 다시 선택해 주세요.'}
                  </p>
                )}
                {feedbackMutation.isSuccess && (
                  <p className="candidate-feedback-message" role="status">
                    {restored ? (
                      <>
                        {candidate.rank == null
                          ? '제외를 취소했어요.'
                          : '후보 목록에 다시 표시해요.'}{' '}
                        이 후보의 알림은 계속 꺼져 있어요.
                      </>
                    ) : clearing ? (
                      '피드백을 취소했어요.'
                    ) : (
                      '피드백을 저장했어요.'
                    )}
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

function formatDate(date: string | null) {
  if (!date) return '정보 없음'
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  return `${year}년 ${month}월 ${day}일`
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.'
}
