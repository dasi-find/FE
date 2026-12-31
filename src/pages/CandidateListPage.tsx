import { useInfiniteQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { Link, useLocation, useParams, useSearchParams } from 'react-router-dom'

import {
  getCandidates,
  type CandidateFeedbackValue,
  type CandidateSummary,
} from '../features/candidate/api/candidateApi'
import { clearUnavailableCandidate } from '../features/candidate/api/candidateCache'
import { stopCandidateCheck, useCheckingCandidates } from '../features/candidate/api/candidateCheck'
import {
  CandidateHeader,
  CandidateImage,
  CandidateScore,
  CandidateScoreNotice,
  CandidateState,
} from '../features/candidate/components/CandidatePresentation'
import { MatchingNotice } from '../features/candidate/components/MatchingNotice'
import {
  isCandidateUnavailable,
  parseCandidateRouteId,
} from '../features/candidate/model/candidateAccess'
import { getMatchingNotice, needsMatchingCheck } from '../features/candidate/model/matchingStatus'
import '../styles/candidate-filter.css'

const feedbackLabels: Record<CandidateFeedbackValue, string> = {
  VERY_SIMILAR: '많이 비슷함',
  UNSURE: '확인 필요',
  NOT_MINE: '제외한 후보',
}

export function CandidateListPage() {
  const queryClient = useQueryClient()
  const { searchCardId } = useParams()
  const parsedSearchCardId = parseCandidateRouteId(searchCardId)
  const isValidId = Number.isSafeInteger(parsedSearchCardId)
  const { state } = useLocation()
  const [searchParams, setSearchParams] = useSearchParams()
  const includeExcluded = searchParams.get('includeExcluded') === 'true'
  function changeFilter(checked: boolean) {
    const next = new URLSearchParams(searchParams)
    if (checked) next.set('includeExcluded', 'true')
    else next.delete('includeExcluded')
    setSearchParams(next, { replace: true, state })
  }

  const cardPath = `/search-cards/${parsedSearchCardId}`
  const backTo =
    state?.from === '/search-cards' || (isValidId && state?.from === cardPath)
      ? state.from
      : '/home'
  const candidateQuery = useInfiniteQuery({
    queryKey: includeExcluded
      ? ['candidates', parsedSearchCardId, { includeExcluded: true }]
      : ['candidates', parsedSearchCardId],
    queryFn: ({ pageParam }) => getCandidates(parsedSearchCardId, pageParam, includeExcluded),
    initialPageParam: 0,
    getNextPageParam: (lastPage) => (lastPage.hasNext ? lastPage.page + 1 : undefined),
    enabled: isValidId,
    retry: false,
  })
  const unavailable = isValidId && isCandidateUnavailable(candidateQuery.error)
  const pages = unavailable || !isValidId ? undefined : candidateQuery.data?.pages
  const candidates = pages?.flatMap((page) => page.content)
  const matchingStatus = pages?.[0].matchingStatus
  const checking = useCheckingCandidates(parsedSearchCardId, matchingStatus)
  useEffect(() => {
    if (!unavailable) return
    stopCandidateCheck(queryClient, parsedSearchCardId)
    // The card can disappear between pages or while an older list is cached.
    clearUnavailableCandidate(queryClient, parsedSearchCardId)
  }, [unavailable, queryClient, parsedSearchCardId])
  const notice = getMatchingNotice(matchingStatus)
  const filterHelp = '제외한 후보가 있다면 위의 스위치를 켜서 확인해 보세요.'
  const waiting = !matchingStatus && (checking || candidateQuery.isFetching)

  return (
    <main className="candidate-shell">
      <section className="candidate-screen">
        <CandidateHeader backTo={unavailable ? '/search-cards' : backTo} title="후보 목록" />
        <div className="candidate-page-content">
          {isValidId && !unavailable && (
            <div className="candidate-list-heading candidate-filter-bar">
              {candidates && candidates.length > 0 && (
                <div>
                  <h1>발견한 후보 {candidateQuery.data?.pages[0].totalElements}개</h1>
                  <span>적합도 높은 순</span>
                </div>
              )}
              <label className="candidate-filter">
                제외한 후보 포함
                <input
                  type="checkbox"
                  role="switch"
                  checked={includeExcluded}
                  onChange={(event) => changeFilter(event.target.checked)}
                />
              </label>
            </div>
          )}
          {(!isValidId || unavailable) && (
            <CandidateState
              title={isValidId ? '이 수색카드를 열 수 없어요.' : '잘못된 수색카드예요.'}
              description="내 수색카드에서 다른 물건의 후보를 확인해 주세요."
              actionLabel="내 수색카드 보기"
              actionTo="/search-cards"
            />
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
          {isValidId &&
            !unavailable &&
            candidateQuery.isError &&
            !candidateQuery.isFetchNextPageError && (
              <CandidateState
                title="후보를 불러오지 못했어요."
                description={getErrorMessage(candidateQuery.error)}
                actionLabel={candidateQuery.isFetching ? '불러오는 중…' : '다시 시도'}
                onAction={() => candidateQuery.refetch()}
                disabled={candidateQuery.isFetching}
              />
            )}
          {!candidateQuery.isError && candidates?.length === 0 && notice && (
            <CandidateState
              title={notice.title}
              description={
                matchingStatus === 'NO_CANDIDATES' && !includeExcluded
                  ? notice.description + ' ' + filterHelp
                  : notice.description
              }
            />
          )}
          {!candidateQuery.isError && candidates?.length === 0 && !notice && (
            <CandidateState
              title={waiting ? '비슷한 후보를 확인하고 있어요.' : '아직 표시할 후보가 없어요.'}
              description={
                waiting
                  ? '추천 후보가 생기면 이 목록에 자동으로 표시돼요.'
                  : includeExcluded
                    ? '추천 후보와 제외한 후보가 모두 없어요.'
                    : filterHelp
              }
            />
          )}
          {candidates &&
            candidates.length > 0 &&
            (!candidateQuery.isError || candidateQuery.isFetchNextPageError) && (
              <>
                {needsMatchingCheck(matchingStatus) && <MatchingNotice status={matchingStatus} />}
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
  const { pathname, search } = useLocation()
  const excluded = candidate.feedback === 'NOT_MINE'
  return (
    <Link
      className="candidate-list-card"
      to={`/candidates/${candidate.candidateId}`}
      state={{ from: pathname + search, listBackTo }}
      viewTransition
    >
      <div className="candidate-list-thumbnail">
        <CandidateImage imageUrl={candidate.imageUrl} itemName={candidate.itemName} />
        {!excluded && candidate.isNew && (
          <span className="candidate-new-badge" aria-label="새 후보">
            !
          </span>
        )}
      </div>
      <div className="candidate-list-copy">
        <div className="candidate-rank">
          {!excluded && candidate.rank != null && <span>추천 {candidate.rank}위</span>}
          {candidate.feedback && (
            <span className={excluded ? 'candidate-excluded-badge' : undefined}>
              {feedbackLabels[candidate.feedback]}
            </span>
          )}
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
      {(candidate.reasons[0] || candidate.evidenceCoverage != null) && (
        <div className="candidate-list-evidence">
          {candidate.reasons[0] && <p className="candidate-list-reason">{candidate.reasons[0]}</p>}
          {candidate.evidenceCoverage != null && (
            <span>근거 충족도 {Math.round(candidate.evidenceCoverage * 100)}%</span>
          )}
        </div>
      )}
    </Link>
  )
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '잠시 후 다시 시도해 주세요.'
}
