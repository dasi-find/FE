import { useInfiniteQuery } from '@tanstack/react-query'
import { Link, useLocation, useParams } from 'react-router-dom'

import {
  getCandidates,
  type CandidateFeedbackValue,
  type CandidateSummary,
} from '../features/candidate/api/candidateApi'
import { useCheckingCandidates } from '../features/candidate/api/candidateCheck'

import {
  CandidateHeader,
  CandidateImage,
  CandidateScore,
  CandidateScoreNotice,
  CandidateState,
} from '../features/candidate/components/CandidatePresentation'

const feedbackLabels: Record<CandidateFeedbackValue, string> = {
  VERY_SIMILAR: '많이 비슷함',
  UNSURE: '확인 필요',
  NOT_MINE: '내 물건 아님',
}

export function CandidateListPage() {
  const { searchCardId } = useParams()
  const parsedSearchCardId = Number(searchCardId)
  const isValidId = Number.isSafeInteger(parsedSearchCardId) && parsedSearchCardId > 0
  const checking = useCheckingCandidates(parsedSearchCardId)
  const { state } = useLocation()
  const cardPath = `/search-cards/${parsedSearchCardId}`
  const backTo =
    state?.from === '/search-cards' || (isValidId && state?.from === cardPath)
      ? state.from
      : '/home'
  const candidateQuery = useInfiniteQuery({
    queryKey: ['candidates', parsedSearchCardId],
    queryFn: ({ pageParam }) => getCandidates(parsedSearchCardId, pageParam),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.hasNext ? lastPage.page + 1 : undefined),
    enabled: isValidId,
  })
  const candidates = candidateQuery.data?.pages.flatMap((page) => page.content)

  return (
    <main className="candidate-shell">
      <section className="candidate-screen">
        <CandidateHeader backTo={backTo} title="후보 목록" />
        <div className="candidate-page-content">
          {!isValidId && (
            <CandidateState title="잘못된 수색카드예요." description="홈에서 다시 선택해 주세요." />
          )}
          {isValidId && candidateQuery.isPending && (
            <div
              className="candidate-page-loading"
              aria-label="후보를 불러오는 중"
              aria-busy="true"
            >
              <span />
              <span />
              <span />
            </div>
          )}
          {candidateQuery.isError && !candidateQuery.isFetchNextPageError && (
            <CandidateState
              title="후보를 불러오지 못했어요."
              description={getErrorMessage(candidateQuery.error)}
              actionLabel={candidateQuery.isFetching ? '불러오는 중…' : '다시 시도'}
              onAction={() => candidateQuery.refetch()}
              disabled={candidateQuery.isFetching}
            />
          )}
          {!candidateQuery.isError && candidates?.length === 0 && (
            <CandidateState
              title={
                checking || candidateQuery.isFetching
                  ? '비슷한 후보를 확인하고 있어요.'
                  : '아직 표시할 후보가 없어요.'
              }
              description={
                checking || candidateQuery.isFetching
                  ? '추천 후보가 생기면 이 목록에 자동으로 표시돼요.'
                  : '새로운 후보가 등록되면 이 목록에서 확인할 수 있어요.'
              }
            />
          )}
          {candidates && candidates.length > 0 && (
            <>
              <div className="candidate-list-heading">
                <h1>발견한 후보 {candidateQuery.data?.pages[0].totalElements}개</h1>
                <span>적합도 높은 순</span>
              </div>
              <ol className="candidate-list" aria-label="후보 목록">
                {candidates.map((candidate) => (
                  <li key={candidate.candidateId}>
                    <CandidateRow candidate={candidate} listBackTo={backTo} />
                  </li>
                ))}
              </ol>
              {candidateQuery.isFetchNextPageError && (
                <p className="candidate-more-error" role="alert">
                  다음 후보를 불러오지 못했어요.
                </p>
              )}
              {candidateQuery.hasNextPage && (
                <button
                  className="candidate-more"
                  type="button"
                  disabled={candidateQuery.isFetching}
                  onClick={() => candidateQuery.fetchNextPage()}
                >
                  {candidateQuery.isFetchingNextPage
                    ? '불러오는 중…'
                    : candidateQuery.isFetchNextPageError
                      ? '다시 시도'
                      : '후보 더 보기'}
                </button>
              )}
              <CandidateScoreNotice />
            </>
          )}
        </div>
      </section>
    </main>
  )
}

function CandidateRow({
  candidate,
  listBackTo,
}: {
  candidate: CandidateSummary
  listBackTo: string
}) {
  const { pathname } = useLocation()
  return (
    <Link
      className="candidate-list-card"
      to={`/candidates/${candidate.candidateId}`}
      state={{ from: pathname, listBackTo }}
      viewTransition
    >
      <div className="candidate-list-thumbnail">
        <CandidateImage imageUrl={candidate.imageUrl} itemName={candidate.itemName} />
        {candidate.isNew && (
          <span className="candidate-new-badge" aria-label="새 후보">
            !
          </span>
        )}
      </div>
      <div className="candidate-list-copy">
        <div className="candidate-rank">
          <span>추천 {candidate.rank}위</span>
          {candidate.feedback && <span>{feedbackLabels[candidate.feedback]}</span>}
        </div>
        <h2>{candidate.itemName}</h2>
        <p>{candidate.storagePlace || '보관기관 정보 없음'}</p>
        {candidate.foundDate && (
          <time dateTime={candidate.foundDate}>
            {candidate.foundDate.replaceAll('-', '.')} 습득
          </time>
        )}
      </div>
      <CandidateScore score={candidate.totalScore} />
      {candidate.reasons[0] && <p className="candidate-list-reason">{candidate.reasons[0]}</p>}
    </Link>
  )
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.'
}
