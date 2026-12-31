import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import {
  Bell,
  CircleAlert,
  CircleCheck,
  CircleStop,
  Clock,
  Search,
  type LucideIcon,
} from 'lucide-react'
import type { MouseEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { ApiError } from '../api/apiError'
import { useListState } from '../app/router/useListState'
import { getCurrentUser } from '../features/auth/model/authSessionStore'
import { HomeBottomNavigation } from '../features/home/components/HomeBottomNavigation'
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
  type NotificationListFilter,
  type NotificationSummary,
  type NotificationType,
} from '../features/notification/api/notificationApi'

const filterOptions: Array<{ value: NotificationListFilter; label: string }> = [
  { value: 'ALL', label: '전체' },
  { value: 'UNREAD', label: '안 읽음' },
]

const notificationTypes: Record<NotificationType, { label: string; icon: LucideIcon }> = {
  NEW_CANDIDATE: { label: '새 후보', icon: Search },
  SEARCH_EXPIRING: { label: '수색 만료 예정', icon: Clock },
  SYSTEM: { label: '서비스 안내', icon: Bell },
  SEARCH_FOUND: { label: '찾음', icon: CircleCheck },
  SEARCH_EXPIRED: { label: '수색 만료', icon: Clock },
  SEARCH_CLOSED: { label: '수색 종료', icon: CircleStop },
}

export function NotificationListPage() {
  const queryClient = useQueryClient()
  const { filter, page, setFilter, setPage } = useListState<NotificationListFilter>('ALL')
  const notificationQuery = useQuery({
    queryKey: ['notifications', filter, page],
    queryFn: () => getNotifications({ filter, page }),
  })
  const unreadCountQuery = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: getUnreadNotificationCount,
  })
  const unreadCount = unreadCountQuery.data?.unreadCount
  const hasUnread =
    unreadCount == null
      ? notificationQuery.data?.content.some((item) => !item.isRead)
      : unreadCount > 0
  const unreadCountLabel = `안 읽은 알림 ${unreadCount ?? 0}개`
  const readAllMutation = useMutation({
    mutationFn: markAllNotificationsRead,
    onSuccess: () => {
      if (filter === 'UNREAD') setPage(0)
      return refreshNotificationQueries(queryClient)
    },
  })

  return (
    <main className="notification-shell">
      <section className="notification-screen">
        <header className="notification-header">
          <div className="notification-toolbar">
            <h1>알림</h1>
            <button
              className="notification-read-all"
              type="button"
              disabled={!hasUnread || readAllMutation.isPending}
              onClick={() => readAllMutation.mutate()}
            >
              {readAllMutation.isPending ? '처리 중…' : '모두 읽음'}
            </button>
          </div>
          <div
            className="notification-filters"
            role="group"
            aria-label="알림 필터"
            data-filter={filter}
          >
            {filterOptions.map((option) => (
              <button
                type="button"
                key={option.value}
                aria-label={option.label}
                aria-describedby={
                  option.value === 'UNREAD' && unreadCount != null ? 'unread-count' : undefined
                }
                aria-pressed={filter === option.value}
                onClick={() => {
                  setFilter(option.value)
                  setPage(0)
                  if (readAllMutation.isSuccess) readAllMutation.reset()
                }}
              >
                {option.label}
                {option.value === 'UNREAD' && unreadCount != null && (
                  <span className="notification-header-count" aria-label={unreadCountLabel}>
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>
            ))}
          </div>
          {unreadCount != null && (
            <span id="unread-count" hidden>
              {unreadCountLabel}
            </span>
          )}
        </header>

        <div className="notification-content" data-tab-scroll key={`${filter}-${page}`}>
          {readAllMutation.isError && (
            <p className="notification-action-message is-error" role="alert">
              전체 읽음 처리에 실패했어요. 다시 시도해 주세요.
            </p>
          )}
          {readAllMutation.isSuccess && (
            <p className="notification-action-message" role="status">
              알림 {readAllMutation.data.updatedCount}개를 읽음 처리했어요.
            </p>
          )}

          {notificationQuery.isPending && <NotificationLoading />}
          {notificationQuery.isError && (
            <NotificationState
              title="알림을 불러오지 못했어요."
              description="잠시 후 다시 시도해 주세요."
              actionLabel={notificationQuery.isFetching ? '불러오는 중…' : '다시 시도'}
              disabled={notificationQuery.isFetching}
              onAction={() => notificationQuery.refetch()}
            />
          )}
          {notificationQuery.data?.content.length === 0 && (
            <NotificationState
              title={filter === 'UNREAD' ? '안 읽은 알림이 없어요.' : '아직 알림이 없어요.'}
              description="새로운 후보나 수색 상태 변경이 생기면 여기에서 알려드릴게요."
            />
          )}
          {notificationQuery.data && notificationQuery.data.content.length > 0 && (
            <ul className="notification-list" aria-label="알림 목록">
              {notificationQuery.data.content.map((notification) => (
                <NotificationItem key={notification.id} notification={notification} />
              ))}
            </ul>
          )}

          {notificationQuery.data && (page > 0 || notificationQuery.data.hasNext) && (
            <nav
              className="search-card-pagination notification-pagination"
              aria-label="알림 페이지"
            >
              <button
                type="button"
                disabled={page === 0 || notificationQuery.isFetching}
                onClick={() => setPage((current) => Math.max(0, current - 1))}
              >
                이전
              </button>
              <span>{page + 1}페이지</span>
              <button
                type="button"
                disabled={!notificationQuery.data.hasNext || notificationQuery.isFetching}
                onClick={() => setPage((current) => current + 1)}
              >
                다음
              </button>
            </nav>
          )}
        </div>

        <HomeBottomNavigation active="notifications" unreadNotificationCount={unreadCount} />
      </section>
    </main>
  )
}

function NotificationItem({ notification }: { notification: NotificationSummary }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const target = getNotificationTarget(notification)
  const { icon: Icon, label } = notificationTypes[notification.type] ?? {
    icon: Bell,
    label: '알림',
  }
  const state = { from: '/notifications' }
  const owner = getCurrentUser()?.id
  const readMutation = useMutation({
    mutationFn: async () => {
      try {
        await markNotificationRead(notification.id)
      } catch (error) {
        // A candidate alert may disappear while this tab is open. Resolve the
        // original candidate link even when the alert itself is gone.
        if (
          !target ||
          notification.type !== 'NEW_CANDIDATE' ||
          !(error instanceof ApiError) ||
          (error.status !== 404 && error.status !== 410)
        )
          throw error
      }
    },
    onSuccess: () => {
      if (getCurrentUser()?.id === owner) void refreshNotificationQueries(queryClient)
    },
  })
  const content = (
    <>
      <span className="notification-item-icon" aria-hidden="true">
        <Icon size={21} />
      </span>
      <div>
        <div className="notification-meta">
          <span>{label}</span>
          {!notification.isRead && <b aria-label="안 읽은 알림" />}
          <time dateTime={notification.createdAt}>{formatCreatedAt(notification.createdAt)}</time>
        </div>
        <h2>{notification.title}</h2>
        <p>{notification.message}</p>
      </div>
    </>
  )

  const openUnreadNotification = (event?: MouseEvent<HTMLAnchorElement>) => {
    if (readMutation.isPending) {
      event?.preventDefault()
      return
    }
    if (notification.isRead) return
    event?.preventDefault()
    // Per-click callbacks stop listening if the user leaves the notification screen.
    readMutation.mutate(undefined, {
      onSuccess: () => {
        if (target && getCurrentUser()?.id === owner)
          navigate(target, { state, viewTransition: true })
      },
    })
  }

  return (
    <li className="notification-item-wrapper">
      {target ? (
        <Link
          className={`notification-item ${notification.isRead ? '' : 'is-unread'}`}
          to={target}
          state={state}
          viewTransition
          aria-busy={readMutation.isPending}
          onClick={openUnreadNotification}
        >
          {content}
        </Link>
      ) : notification.isRead ? (
        <article className="notification-item">{content}</article>
      ) : (
        <button
          className="notification-item is-unread"
          type="button"
          disabled={readMutation.isPending}
          onClick={() => readMutation.mutate()}
        >
          {content}
        </button>
      )}
      {readMutation.isError && (
        <p className="notification-item-error" role="alert">
          읽음 처리에 실패했어요. 알림을 다시 눌러 주세요.
        </p>
      )}
    </li>
  )
}

function NotificationLoading() {
  return (
    <div className="notification-loading" aria-label="알림을 불러오는 중" aria-busy="true">
      <span />
      <span />
      <span />
    </div>
  )
}

function NotificationState({
  title,
  description,
  actionLabel,
  disabled,
  onAction,
}: {
  title: string
  description: string
  actionLabel?: string
  disabled?: boolean
  onAction?: () => void
}) {
  const Icon = onAction ? CircleAlert : Bell
  return (
    <div className="notification-state" role={onAction ? 'alert' : 'status'}>
      <Icon size={40} strokeWidth={1.7} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{description}</p>
      {actionLabel && onAction && (
        <button type="button" disabled={disabled} onClick={onAction}>
          {actionLabel}
        </button>
      )}
    </div>
  )
}

function getNotificationTarget(notification: NotificationSummary) {
  const { type, referenceType, referenceId } = notification
  if (!referenceId || !Number.isSafeInteger(referenceId) || referenceId < 1) return null
  if (type === 'NEW_CANDIDATE' && referenceType === 'CANDIDATE') {
    return `/candidates/${referenceId}`
  }
  if (
    referenceType === 'SEARCH_CARD' &&
    ['SEARCH_EXPIRING', 'SEARCH_EXPIRED', 'SEARCH_FOUND', 'SEARCH_CLOSED'].includes(type)
  ) {
    return `/search-cards/${referenceId}`
  }
  return null
}

function formatCreatedAt(value: string) {
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return new Intl.DateTimeFormat('ko-KR', {
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date)
}

function refreshNotificationQueries(queryClient: QueryClient) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    queryClient.invalidateQueries({ queryKey: ['home-summary'] }),
  ])
}
