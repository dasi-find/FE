import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft, ChevronRight, CircleAlert } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'

import { BackLink } from '../app/router/BackLink'
import {
  deactivateCandidateLists,
  removeSearchCardCandidates,
} from '../features/candidate/api/candidateCache'
import { stopCandidateCheck, useCheckingCandidates } from '../features/candidate/api/candidateCheck'
import { MatchingNotice } from '../features/candidate/components/MatchingNotice'
import { needsMatchingCheck } from '../features/candidate/model/matchingStatus'
import {
  closeSearchCard,
  deleteSearchCard,
  getSearchCard,
  markSearchCardFound,
  type FoundReason,
  type SearchCardDetail,
} from '../features/searchCard/api/searchCardApi'
import { SearchPhoto, SearchStatus } from '../features/searchCard/components/SearchCardSummary'
import {
  formatAnalysisFeatures,
  isManualAnalysis,
  isTextAnalysis,
} from '../features/searchCard/model/searchCardAnalysis'
import { categoryOptions } from '../features/searchCard/model/searchCardDraft'

const foundReasons: { value: FoundReason; label: string }[] = [
  { value: 'FOUND_BY_RECOMMENDATION', label: 'Refind 후보를 통해 찾음' },
  { value: 'FOUND_OTHER_WAY', label: '다른 방법으로 찾음' },
]

export function SearchCardDetailPage() {
  const { searchCardId } = useParams()
  const from = useLocation().state?.from
  const backTo = from === '/notifications' || from === '/home' ? from : '/search-cards'
  const backLabel =
    backTo === '/notifications' ? '알림' : backTo === '/home' ? '홈' : '수색카드 목록'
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
          <BackLink to={backTo} aria-label={`${backLabel}으로 돌아가기`}>
            <ChevronLeft size={27} aria-hidden="true" />
          </BackLink>
          <strong>수색카드 상세</strong>
          {isValidId && searchCardQuery.data?.status === 'ACTIVE' ? (
            <Link
              viewTransition
              className="search-card-detail-edit-link"
              state={{ from: backTo }}
              to={`/search-cards/${parsedSearchCardId}/edit`}
              aria-label="수색카드 수정"
            >
              수정
            </Link>
          ) : (
            <span />
          )}
        </header>

        <div className="candidate-page-content search-card-detail-content">
          {!isValidId && (
            <SearchCardDetailState
              title="잘못된 수색카드예요."
              description="수색카드 목록에서 다시 선택해 주세요."
              listLink
            />
          )}

          {isValidId && searchCardQuery.isPending && (
            <div
              className="search-card-detail-loading"
              aria-label="수색카드 상세를 불러오는 중"
              aria-busy="true"
            >
              <span />
              <span />
              <span />
            </div>
          )}

          {isValidId && searchCardQuery.isError && !searchCardQuery.data && (
            <SearchCardDetailState
              title="수색카드를 불러오지 못했어요."
              description="잠시 후 다시 시도해 주세요."
              isRetrying={searchCardQuery.isFetching}
              onRetry={() => searchCardQuery.refetch()}
            />
          )}

          {searchCardQuery.data && <SearchCardDetailContent searchCard={searchCardQuery.data} />}
        </div>
      </section>
    </main>
  )
}

function SearchCardDetailContent({ searchCard }: { searchCard: SearchCardDetail }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [isFoundDialogOpen, setIsFoundDialogOpen] = useState(false)
  const [foundReason, setFoundReason] = useState<FoundReason>()
  const [isCloseDialogOpen, setIsCloseDialogOpen] = useState(false)
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false)
  const canDelete = ['FOUND', 'CLOSED', 'EXPIRED'].includes(searchCard.status)
  const { analysis, candidateCount, unreadCandidateCount } = searchCard
  const showUnread = candidateCount == null && unreadCandidateCount != null
  const count = candidateCount ?? unreadCandidateCount
  const matchingStatus = searchCard.status === 'ACTIVE' ? searchCard.matchingStatus : undefined
  const checking = useCheckingCandidates(searchCard.id, matchingStatus)
  const awaitingCount = needsMatchingCheck(matchingStatus) || matchingStatus === 'UNKNOWN'

  async function finishSearch(status: 'CLOSED' | 'FOUND') {
    const queryKey = ['search-card', searchCard.id]
    stopCandidateCheck(queryClient, searchCard.id)
    await queryClient.cancelQueries({ queryKey, exact: true })
    queryClient.setQueryData<SearchCardDetail>(queryKey, (current) =>
      current ? { ...current, status, matchingStatus: 'INACTIVE' } : current,
    )
    await Promise.all([
      deactivateCandidateLists(queryClient, searchCard.id),
      queryClient.invalidateQueries({ queryKey: ['search-cards'] }),
      queryClient.invalidateQueries({ queryKey: ['home-summary'] }),
    ])
  }

  const closeMutation = useMutation({
    mutationFn: () => closeSearchCard(searchCard.id),
    onSuccess: async (closedSearchCard) => {
      await finishSearch(closedSearchCard.status)
      setIsCloseDialogOpen(false)
    },
  })
  const foundMutation = useMutation({
    mutationFn: (reason: FoundReason) => markSearchCardFound(searchCard.id, reason),
    onSuccess: async (foundSearchCard) => {
      await finishSearch(foundSearchCard.status)
      setIsFoundDialogOpen(false)
    },
  })
  const deleteMutation = useMutation({
    mutationFn: () => deleteSearchCard(searchCard.id),
    onSuccess: async () => {
      stopCandidateCheck(queryClient, searchCard.id)
      removeSearchCardCandidates(queryClient, searchCard.id)
      queryClient.removeQueries({ queryKey: ['search-card', searchCard.id], exact: true })
      // Card deletion cascades to its notifications, including candidate links.
      queryClient.removeQueries({ queryKey: ['notifications'] })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['search-cards'] }),
        queryClient.invalidateQueries({ queryKey: ['home-summary'] }),
      ])
      navigate('/search-cards', { replace: true, viewTransition: true })
    },
  })

  return (
    <>
      <article className="search-card-detail-hero">
        <div className="search-card-detail-image">
          <SearchPhoto
            src={searchCard.images?.[0]?.imageUrl ?? searchCard.imageUrls?.[0]}
            alt={`${searchCard.itemName} 대표 사진`}
          />
        </div>
        <div className="search-card-detail-title">
          <SearchStatus status={searchCard.status} />
          <h1>{searchCard.itemName}</h1>
          <p>
            {formatDate(searchCard.lostDate)} · {searchCard.lostLocation.placeName}
          </p>
        </div>
      </article>
      <div className="search-card-detail-summary">
        <div className="search-card-detail-score">
          <span>최고 적합도</span>
          <strong>
            {searchCard.bestCandidateScore === null
              ? '—'
              : `${Math.round(searchCard.bestCandidateScore)}점`}
          </strong>
        </div>
        <div>
          <span>{showUnread ? '미확인 후보' : '전체 후보'}</span>
          <strong aria-live="polite">
            {!count && !matchingStatus && checking && searchCard.status === 'ACTIVE'
              ? '확인 중'
              : count == null || (!count && awaitingCount)
                ? '—'
                : `${count}개`}
          </strong>
        </div>
        <div>
          <span>수색 만료일</span>
          <strong>{formatExpiration(searchCard.searchExpiresAt)}</strong>
        </div>
      </div>

      <MatchingNotice status={matchingStatus} />
      <Link
        viewTransition
        className="search-card-candidate-link"
        state={{ from: `/search-cards/${searchCard.id}` }}
        to={`/search-cards/${searchCard.id}/candidates`}
      >
        후보 목록 확인하기
        {candidateCount != null && unreadCandidateCount != null && (
          <span>미확인 {unreadCandidateCount}개</span>
        )}
        <ChevronRight size={20} aria-hidden="true" />
      </Link>

      <DetailSection title="기본 정보">
        <dl className="search-card-detail-grid">
          <DetailRow
            label="카테고리"
            value={
              categoryOptions.find(({ value }) => value === searchCard.category)?.label ??
              searchCard.category
            }
          />
          <DetailRow label="색상" value={searchCard.colors.join(' · ') || '정보 없음'} />
          <DetailRow label="브랜드" value={searchCard.brand || '정보 없음'} />
          <DetailRow label="재질" value={searchCard.material || '정보 없음'} />
          {!!(searchCard.images?.length || searchCard.imageUrls?.length) && (
            <DetailRow
              label="사진 분석"
              value={
                searchCard.photoAnalysisConsent == null
                  ? '설정 미확인'
                  : searchCard.photoAnalysisConsent
                    ? '동의함'
                    : '동의하지 않음'
              }
            />
          )}
        </dl>
      </DetailSection>

      <DetailSection title="분실 정보">
        <dl className="search-card-detail-grid">
          <DetailRow label="날짜" value={formatDate(searchCard.lostDate)} />
          <DetailRow
            label="시간"
            value={formatLostTime(searchCard.lostStartTime, searchCard.lostEndTime)}
          />
          <DetailRow label="장소" value={searchCard.lostLocation.placeName} />
          <DetailRow label="주소" value={searchCard.lostLocation.address} />
        </dl>
        {searchCard.lostLocation.description && (
          <p className="search-card-detail-description">{searchCard.lostLocation.description}</p>
        )}
      </DetailSection>

      <DetailSection title="기억나는 특징">
        <p className="search-card-detail-description">
          {searchCard.featureDescription || '입력된 특징이 없어요.'}
        </p>
      </DetailSection>

      {(!analysis || !isManualAnalysis(analysis)) && (
        <DetailSection
          title={
            analysis && isTextAnalysis(analysis) ? '입력 당시의 텍스트 분석 결과' : 'AI 분석 결과'
          }
        >
          {analysis ? (
            <dl className="search-card-detail-grid">
              {analysis.itemName && <DetailRow label="분석 종류" value={analysis.itemName} />}
              {analysis.colors && (
                <DetailRow label="분석 색상" value={analysis.colors.join(' · ') || '정보 없음'} />
              )}
              <DetailRow
                label="추출 특징"
                value={formatAnalysisFeatures(analysis) || '정보 없음'}
              />
              {analysis.ocrText !== undefined && (
                <DetailRow label="추출 문자" value={analysis.ocrText || '정보 없음'} />
              )}
            </dl>
          ) : (
            <p className="search-card-detail-description">저장된 AI 분석 결과가 없어요.</p>
          )}
        </DetailSection>
      )}

      {searchCard.status === 'ACTIVE' && (
        <section className="search-card-detail-actions">
          <h2>수색 관리</h2>
          <div className="search-card-status-actions">
            <button
              className="search-card-found-button"
              type="button"
              onClick={() => setIsFoundDialogOpen(true)}
            >
              물건을 찾았어요
            </button>
            <button type="button" onClick={() => setIsCloseDialogOpen(true)}>
              수색 종료
            </button>
          </div>
        </section>
      )}

      {canDelete && (
        <section className="search-card-detail-actions search-card-delete-actions">
          <h2>수색카드 관리</h2>
          <button type="button" onClick={() => setIsDeleteDialogOpen(true)}>
            수색카드 삭제
          </button>
        </section>
      )}

      <ActionSheet
        open={isFoundDialogOpen}
        title="물건을 찾았나요?"
        description="찾은 방법을 선택해 주세요. 완료하면 새 후보 알림이 멈춰요."
        confirm="찾음 완료하기"
        pending="처리 중…"
        error="찾음 완료를 처리하지 못했어요. 다시 시도해 주세요."
        mutation={foundMutation}
        onConfirm={foundReason ? () => foundMutation.mutate(foundReason) : undefined}
        onCancel={() => {
          setFoundReason(undefined)
          setIsFoundDialogOpen(false)
        }}
      >
        <fieldset
          className="search-found-options"
          aria-label="찾은 방법"
          disabled={foundMutation.isPending}
        >
          {foundReasons.map(({ value, label }) => (
            <label key={value}>
              <input
                type="radio"
                name="foundReason"
                value={value}
                checked={foundReason === value}
                onChange={() => {
                  foundMutation.reset()
                  setFoundReason(value)
                }}
              />
              {label}
            </label>
          ))}
        </fieldset>
      </ActionSheet>
      <ActionSheet
        open={isCloseDialogOpen}
        title="수색을 종료할까요?"
        description="새 후보 알림이 멈춰요. 수색카드와 기존 후보는 계속 확인할 수 있어요."
        confirm="종료하기"
        pending="종료 중…"
        cancel="계속 수색하기"
        error="수색을 종료하지 못했어요. 다시 시도해 주세요."
        destructive
        mutation={closeMutation}
        onConfirm={() => closeMutation.mutate()}
        onCancel={() => setIsCloseDialogOpen(false)}
      />
      <ActionSheet
        open={isDeleteDialogOpen}
        title="수색카드를 삭제할까요?"
        description="삭제하면 수색카드와 연결된 후보 기록을 다시 확인할 수 없어요."
        confirm="삭제하기"
        pending="삭제 중…"
        error="수색카드를 삭제하지 못했어요. 다시 시도해 주세요."
        destructive
        mutation={deleteMutation}
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setIsDeleteDialogOpen(false)}
      />
    </>
  )
}

function ActionSheet({
  open,
  title,
  description,
  confirm,
  pending,
  cancel = '취소',
  error,
  destructive,
  mutation,
  children,
  onConfirm,
  onCancel,
}: {
  open: boolean
  title: string
  description: string
  confirm: string
  pending: string
  cancel?: string
  error: string
  destructive?: boolean
  mutation: { isPending: boolean; isError: boolean; reset: () => void }
  children?: ReactNode
  onConfirm: (() => void) | undefined
  onCancel: () => void
}) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const descriptionId = useId()

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog || open === dialog.open) return
    if (!dialog.showModal) dialog.open = open
    else if (open) dialog.showModal()
    else dialog.close()
  }, [open])

  const dismiss = () => {
    if (mutation.isPending) return
    mutation.reset()
    onCancel()
  }

  return (
    <dialog
      ref={dialogRef}
      className="search-action-sheet"
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      aria-modal="true"
      onClick={(event) => {
        if (event.target === event.currentTarget) dismiss()
      }}
      onCancel={(event) => {
        event.preventDefault()
        dismiss()
      }}
    >
      <div>
        <h2 id={titleId}>{title}</h2>
        <p id={descriptionId}>{description}</p>
        {children}
        {mutation.isError && (
          <p className="search-submit-error" role="alert">
            {error}
          </p>
        )}
        <div className="search-action-buttons">
          <button type="button" disabled={mutation.isPending} onClick={dismiss}>
            {cancel}
          </button>
          <button
            type="button"
            className={destructive ? 'is-destructive' : ''}
            disabled={mutation.isPending || !onConfirm}
            onClick={onConfirm}
          >
            {mutation.isPending ? pending : confirm}
          </button>
        </div>
      </div>
    </dialog>
  )
}

function DetailSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="search-card-detail-section">
      <h2>{title}</h2>
      {children}
    </section>
  )
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd>{value}</dd>
    </div>
  )
}

function SearchCardDetailState({
  title,
  description,
  isRetrying = false,
  onRetry,
  listLink = false,
}: {
  title: string
  description: string
  isRetrying?: boolean
  onRetry?: () => void
  listLink?: boolean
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
    </div>
  )
}

function formatDate(date: string) {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) return date
  return `${year}년 ${month}월 ${day}일`
}

function formatLostTime(start: string | null, end: string | null) {
  if (!start && !end) return '시간 미상'
  if (start && end) return `${start.slice(0, 5)} ~ ${end.slice(0, 5)}`
  return (start ?? end)?.slice(0, 5) ?? '시간 미상'
}

function formatExpiration(searchExpiresAt: string | null) {
  if (!searchExpiresAt) return '없음'
  return searchExpiresAt.slice(0, 10).replaceAll('-', '.')
}
