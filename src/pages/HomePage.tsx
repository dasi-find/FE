import { useQuery } from '@tanstack/react-query'
import { ChevronRight, CircleAlert, Plus, Radar } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'

import { getCurrentUser, subscribeCurrentUser } from '../features/auth/model/authSessionStore'
import { getCandidateDetail } from '../features/candidate/api/candidateApi'
import { useMatchingSummaryRefresh } from '../features/candidate/api/candidateCheck'
import { CandidateImage } from '../features/candidate/components/CandidatePresentation'
import { getMatchingNotice, needsMatchingCheck } from '../features/candidate/model/matchingStatus'
import {
  getHomeSummary,
  type HomeSummary,
  type NewCandidateSummary,
} from '../features/home/api/homeApi'
import { HomeBottomNavigation } from '../features/home/components/HomeBottomNavigation'

const fromHome = { from: '/home' }

export function HomePage() {
  const user = useSyncExternalStore(subscribeCurrentUser, getCurrentUser, getCurrentUser)
  const home = useQuery({ queryKey: ['home-summary'], queryFn: getHomeSummary })
  useMatchingSummaryRefresh(
    !home.isError &&
      !!home.data?.activeSearchCards.some((card) => needsMatchingCheck(card.matchingStatus)),
    home.refetch,
  )
  const empty =
    home.data &&
    !home.data.activeSearchCards.length &&
    !home.data.newCandidates.some((c) => c.isNew)

  return (
    <main className="home-shell">
      <section className="home-screen">
        <div className="home-content" data-tab-scroll>
          <header className="home-header">
            <span className="app-name">Refind</span>
            {!empty && (
              <Link viewTransition to="/search-cards/new" state={fromHome}>
                <Plus size={18} strokeWidth={2.5} aria-hidden="true" /> 새 수색
              </Link>
            )}
          </header>
          <p className="home-greeting">
            {user?.name ? '안녕하세요, ' + user.name + '님' : '안녕하세요'}
          </p>
          {home.isPending && (
            <div className="home-loading" aria-label="홈 정보를 불러오는 중" aria-busy="true">
              <span />
              <span />
            </div>
          )}
          {home.isError && (
            <div className="home-error" role="alert">
              <CircleAlert aria-hidden="true" />
              <h1>홈 정보를 불러오지 못했어요.</h1>
              <p>{home.error.message || '잠시 후 다시 시도해 주세요.'}</p>
              <button type="button" onClick={() => home.refetch()} disabled={home.isFetching}>
                {home.isFetching ? '다시 불러오는 중…' : '다시 시도'}
              </button>
            </div>
          )}
          {empty && (
            <div className="home-empty">
              <h1>
                어떤 물건을
                <br />
                잃어버리셨나요?
              </h1>
              <p>
                사진이 없어도 기억나는 특징만으로
                <br />
                수색을 시작할 수 있어요.
              </p>
              <img src="/refind-mark.svg" alt="" width="100" height="100" />
              <Link
                viewTransition
                className="primary-button"
                to="/search-cards/new"
                state={fromHome}
              >
                <Plus size={20} aria-hidden="true" /> 잃어버린 물건 등록
              </Link>
            </div>
          )}
          {home.data && !empty && <HomeUpdates summary={home.data} />}
        </div>
        <HomeBottomNavigation
          active="home"
          unreadNotificationCount={home.data?.unreadNotificationCount}
        />
      </section>
    </main>
  )
}

function HomeUpdates({ summary }: { summary: HomeSummary }) {
  const fresh = summary.newCandidates.filter((candidate) => candidate.isNew)
  const failed =
    summary.activeSearchCards.length > 0 &&
    summary.activeSearchCards.every((card) => card.matchingStatus === 'FAILED')
      ? getMatchingNotice('FAILED')
      : undefined
  const best = fresh.reduce<NewCandidateSummary | undefined>(
    (top, c) => (!top || c.totalScore > top.totalScore ? c : top),
    undefined,
  )
  return (
    <>
      {best ? (
        <>
          <h1>새로운 후보가 있어요</h1>
          <FeaturedCandidate key={best.id} candidate={best} />
        </>
      ) : (
        <>
          <h1>{failed?.title ?? '계속 수색하고 있어요'}</h1>
          <div className="home-monitoring">
            {failed ? (
              <>
                <CircleAlert size={32} aria-hidden="true" />
                <p>{failed.description}</p>
              </>
            ) : (
              <>
                <Radar size={32} aria-hidden="true" />
                <p>
                  새로 등록된 경찰청 습득물과 비교해
                  <br />
                  비슷한 후보가 생기면 알려드려요.
                </p>
              </>
            )}
          </div>
        </>
      )}
      {summary.activeSearchCards.length > 0 && (
        <section aria-labelledby="active-search-title">
          <div className="home-section-heading">
            <h2 id="active-search-title">진행 중인 수색</h2>
            <Link viewTransition to="/search-cards">
              전체 보기 <ChevronRight size={15} aria-hidden="true" />
            </Link>
          </div>
          <div className="home-card-list">
            {summary.activeSearchCards.slice(0, 2).map((card) => {
              const hasFresh = fresh.some((c) => c.searchCardId === card.id)
              const [, month, day] = card.lostDate.split('-').map(Number)
              const date = month && day ? month + '월 ' + day + '일' : card.lostDate
              const days = card.daysRemaining <= 0 ? '오늘 종료' : card.daysRemaining + '일 남음'
              return (
                <article key={card.id}>
                  <Link
                    viewTransition
                    to={'/search-cards/' + card.id}
                    state={fromHome}
                    className="home-card-detail"
                  >
                    <div>
                      <h3>{card.itemName}</h3>
                      <small>{[date, card.lostPlaceName].filter(Boolean).join(' · ')}</small>
                    </div>
                    <span>{days}</span>
                    <ChevronRight size={18} aria-hidden="true" />
                  </Link>
                  <Link
                    viewTransition
                    to={'/search-cards/' + card.id + '/candidates'}
                    state={fromHome}
                    className="home-card-candidates"
                  >
                    <span>
                      {card.bestCandidateScore == null || needsMatchingCheck(card.matchingStatus)
                        ? (getMatchingNotice(card.matchingStatus)?.label ?? '아직 후보가 없어요')
                        : '최고 적합도 ' + Math.round(card.bestCandidateScore) + '점'}
                    </span>
                    <strong>{hasFresh && <b role="img" aria-label="새 후보" />} 후보 보기</strong>
                  </Link>
                </article>
              )
            })}
          </div>
        </section>
      )}
    </>
  )
}

function FeaturedCandidate({ candidate }: { candidate: NewCandidateSummary }) {
  // The read receipt belongs to the detail page. Only fetch the photo here.
  const photo = useQuery({
    queryKey: ['candidate', candidate.id],
    queryFn: () => getCandidateDetail(candidate.id),
    select: (detail) => detail.policeItem.imageUrl,
    retry: false,
  })
  return (
    <Link
      viewTransition
      className="home-featured"
      to={'/candidates/' + candidate.id}
      state={fromHome}
    >
      <div className="home-featured-photo">
        {!photo.isPending && (
          <CandidateImage imageUrl={photo.data ?? null} itemName={candidate.itemName} />
        )}
      </div>
      <div className="home-featured-copy">
        <span>적합도 {Math.round(candidate.totalScore)}점</span>
        <h2>{candidate.itemName}</h2>
        <p>{candidate.storagePlace}</p>
      </div>
      <strong>
        후보 확인하기 <ChevronRight size={18} aria-hidden="true" />
      </strong>
    </Link>
  )
}
