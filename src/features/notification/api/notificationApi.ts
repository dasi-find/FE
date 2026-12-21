import { httpClient } from '../../../api/httpClient'
import type { ApiResponse, PageResult } from '../../../api/types'

export type NotificationType =
  | 'NEW_CANDIDATE'
  | 'SEARCH_EXPIRING'
  | 'SEARCH_EXPIRED'
  | 'SYSTEM'
  | 'SEARCH_FOUND'
  | 'SEARCH_CLOSED'

export type NotificationSummary = {
  id: number
  type: NotificationType
  title: string
  message: string
  isRead: boolean
  createdAt: string
  referenceType: 'CANDIDATE' | 'SEARCH_CARD' | null
  referenceId: number | null
}

type LegacyNotificationSummary = Omit<
  NotificationSummary,
  'id' | 'referenceType' | 'referenceId'
> & {
  notificationId: number
  searchCardId: number | null
  candidateId: number | null
}

export type NotificationListFilter = 'ALL' | 'UNREAD'

export type NotificationReadResult = {
  notificationId: number
  isRead: true
}

export type NotificationReadAllResult = { updatedCount: number }
export type NotificationUnreadCountResult = { unreadCount: number }

function normalizeNotification(
  item: NotificationSummary | LegacyNotificationSummary,
): NotificationSummary {
  if ('id' in item) return item
  const { notificationId, candidateId, searchCardId, ...rest } = item
  if (item.type === 'NEW_CANDIDATE') {
    return { ...rest, id: notificationId, referenceType: 'CANDIDATE', referenceId: candidateId }
  }
  if (item.type !== 'SYSTEM' && searchCardId) {
    return { ...rest, id: notificationId, referenceType: 'SEARCH_CARD', referenceId: searchCardId }
  }
  return { ...rest, id: notificationId, referenceType: null, referenceId: null }
}

export async function getNotifications({
  filter,
  page,
  size = 20,
}: {
  filter: NotificationListFilter
  page: number
  size?: number
}) {
  const { data } = await httpClient.get<
    ApiResponse<PageResult<NotificationSummary | LegacyNotificationSummary>>
  >('/v1/notifications', { params: { unreadOnly: filter === 'UNREAD', page, size } })
  return { ...data.result, content: data.result.content.map(normalizeNotification) }
}

export async function getUnreadNotificationCount() {
  const { data } = await httpClient.get<ApiResponse<NotificationUnreadCountResult>>(
    '/v1/notifications/unread-count',
  )
  return data.result
}

export async function markNotificationRead(notificationId: number) {
  const { data } = await httpClient.post<ApiResponse<NotificationReadResult>>(
    `/v1/notifications/${notificationId}/read`,
  )
  return data.result
}

export async function markAllNotificationsRead() {
  const { data } = await httpClient.post<
    ApiResponse<NotificationReadAllResult | { readCount: number }>
  >('/v1/notifications/read-all')
  return 'updatedCount' in data.result ? data.result : { updatedCount: data.result.readCount }
}
