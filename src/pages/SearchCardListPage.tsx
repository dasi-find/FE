import { useQuery } from '@tanstack/react-query'
import { CircleAlert, Layers, Plus, Search } from 'lucide-react'
import { useRef } from 'react'
import { Link } from 'react-router-dom'

import { useListState } from '../app/router/useListState'
import { useMatchingSummaryRefresh } from '../features/candidate/api/candidateCheck'
import { getMatchingNotice, needsMatchingCheck } from '../features/candidate/model/matchingStatus'
import { HomeBottomNavigation } from '../features/home/components/HomeBottomNavigation'
import { getSearchCards, type SearchCardListFilter } from '../features/searchCard/api/searchCardApi'
import { SearchPhoto, SearchStatus } from '../features/searchCard/components/SearchCardSummary'

const filters: Array<{ value: SearchCardListFilter; label: string }> = [
  { value: 'ALL', label: '전체' },
  { value: 'ACTIVE', label: '수색 중' },
  { value: 'FOUND', label: '찾음' },
  { value: 'CLOSED', label: '종료' },
  { value: 'EXPIRED', label: '기간 만료' },
]

export function SearchCardListPage() {
  const screen = useRef<HTMLElement>(null)
  const { filter, page, setFilter, setPage } = useListState<SearchCardListFilter>('ALL')
  const searchCardsQuery = useQuery({
    queryKey: ['search-cards', filter, page],
    queryFn: () => getSearchCards({ status: filter, page }),
  })
  useMatchingSummaryRefresh(
    !searchCardsQuery.isError &&
      !!searchCardsQuery.data?.content.some(
        (card) => card.status === 'ACTIVE' && needsMatchingCheck(card.matchingStatus),
      ),
    searchCardsQuery.refetch,
  )

  const changePage = (next: number) => {
    setPage(next)
    if (screen.current) screen.current.scrollTop = 0
  }

  const selectFilter = (nextFilter: SearchCardListFilter) => {
    setFilter(nextFilter)
    changePage(0)
  }

  return (
    <main className="search-card-list-shell">
      <section className="search-card-list-screen" ref={screen}>
        <header className="search-card-list-header">
          <h1>내 수색카드</h1>
          <Link
            viewTransition
            to="/search-cards/new"
            state={{ from: '/search-cards' }}
            aria-label="새 수색 추가"
          >
            <Plus size={26} aria-hidden="true" />
          </Link>
        </header>
        <div className="search-card-list-content">
          <div
            className="search-segments search-card-filters"
            role="group"
            aria-label="수색 상태 필터"
          >
            <span
              aria-hidden="true"
              style={{
                transform: `translateX(${filters.findIndex(({ value }) => value === filter) * 100}%)`,
              }}
            />
            {filters.map(({ value, label }) => (
              <button
                type="button"
                key={value}
                aria-pressed={filter === value}
                onClick={() => selectFilter(value)}
              >
                {label}
              </button>
            ))}
          </div>

          {searchCardsQuery.isPending && (
            <div
              className="search-card-list-loading"
              aria-busy="true"
              aria-label="수색카드를 불러오는 중"
            >
              <span />
              <span />
              <span />
            </div>
          )}

          {searchCardsQuery.isError && (
            <div className="search-card-list-state" role="alert">
              <CircleAlert aria-hidden="true" size={40} strokeWidth={1.7} />
              <strong>수색카드를 불러오지 못했어요.</strong>
              <p>잠시 후 다시 시도해 주세요.</p>
              <button
                type="button"
                disabled={searchCardsQuery.isFetching}
                onClick={() => searchCardsQuery.refetch()}
              >
                {searchCardsQuery.isFetching ? '불러오는 중...' : '다시 시도'}
              </button>
            </div>
          )}

          {searchCardsQuery.data && searchCardsQuery.data.content.length === 0 && page > 0 && (
            <div className="search-card-list-state">
              <strong>이 페이지에 남은 수색카드가 없어요.</strong>
              <button type="button" onClick={() => changePage(page - 1)}>
                이전 페이지
              </button>
            </div>
          )}

          {searchCardsQuery.data && searchCardsQuery.data.content.length === 0 && page === 0 && (
            <div className="search-card-list-state is-empty">
              <Search size={42} strokeWidth={1.7} aria-hidden="true" />
              <strong>해당하는 수색카드가 없어요.</strong>
              <p>새 수색을 시작하면 이곳에서 진행 상태를 확인할 수 있어요.</p>
              <Link viewTransition to="/search-cards/new" state={{ from: '/search-cards' }}>
                새 수색 시작하기
              </Link>
            </div>
          )}

          {searchCardsQuery.data && searchCardsQuery.data.content.length > 0 && (
            <>
              <ul key={`${filter}-${page}`} className="search-card-list">
                {searchCardsQuery.data.content.map((searchCard) => (
                  <li className="search-card-list-item" key={searchCard.id}>
                    <Link
                      viewTransition
                      className="search-card-list-detail"
                      state={{ from: '/search-cards' }}
                      to={`/search-cards/${searchCard.id}`}
                    >
                      <div className="search-card-list-image">
                        {searchCard.imageUrl ? (
                          <SearchPhoto src={searchCard.imageUrl} alt="" />
                        ) : (
                          <Layers
                            aria-hidden="true"
                            size={25}
                            color="var(--blue)"
                            strokeWidth={1.7}
                          />
                        )}
                        {searchCard.unreadCandidateCount !== undefined &&
                          searchCard.unreadCandidateCount > 0 && (
                            <b aria-label={`미확인 후보 ${searchCard.unreadCandidateCount}개`}>
                              {searchCard.unreadCandidateCount > 99
                                ? '99+'
                                : searchCard.unreadCandidateCount}
                            </b>
                          )}
                      </div>
                      <div className="search-card-list-copy">
                        <div className="search-card-list-meta">
                          <SearchStatus status={searchCard.status} />
                          <span>
                            {searchCard.status === 'ACTIVE' &&
                            searchCard.matchingStatus &&
                            searchCard.matchingStatus !== 'COMPLETED' ? (
                              getMatchingNotice(searchCard.matchingStatus)?.label
                            ) : (
                              <>
                                최고 적합도{' '}
                                <strong>
                                  {searchCard.bestCandidateScore === null
                                    ? '—'
                                    : `${Math.round(searchCard.bestCandidateScore)}점`}
                                </strong>
                              </>
                            )}
                          </span>
                        </div>
                        <h2>{searchCard.itemName}</h2>
                        <p>
                          {formatDate(searchCard.lostDate)} · {searchCard.lostPlaceName}
                        </p>
                        <small>{formatExpiration(searchCard.searchExpiresAt)}</small>
                      </div>
                    </Link>
                    <Link
                      viewTransition
                      className="search-card-list-candidates"
                      state={{ from: '/search-cards' }}
                      to={`/search-cards/${searchCard.id}/candidates`}
                      aria-label={`${searchCard.itemName} 후보 보기`}
                    >
                      <span>후보 보기</span>
                    </Link>
                  </li>
                ))}
              </ul>

              {(page > 0 || searchCardsQuery.data.hasNext) && (
                <nav className="search-card-pagination" aria-label="수색카드 페이지">
                  <button type="button" disabled={page === 0} onClick={() => changePage(page - 1)}>
                    이전
                  </button>
                  <span>{page + 1}페이지</span>
                  <button
                    type="button"
                    disabled={!searchCardsQuery.data.hasNext}
                    onClick={() => changePage(page + 1)}
                  >
                    다음
                  </button>
                </nav>
              )}
            </>
          )}
        </div>

        <HomeBottomNavigation active="search" />
      </section>
    </main>
  )
}

function formatDate(date: string) {
  const [, month, day] = date.split('-').map(Number)
  if (!month || !day) return date
  return `${month}월 ${day}일`
}

function formatExpiration(searchExpiresAt: string | null) {
  if (!searchExpiresAt) return '수색 만료일 없음'
  const date = searchExpiresAt.slice(0, 10)
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return `만료 ${searchExpiresAt}`
  return `만료 ${year}.${String(month).padStart(2, '0')}.${String(day).padStart(2, '0')}`
}
