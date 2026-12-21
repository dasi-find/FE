import { beforeEach, describe, expect, it, vi } from 'vitest'

import { httpClient } from '../../../api/httpClient'
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from './notificationApi'

vi.mock('../../../api/httpClient', () => ({
  httpClient: { get: vi.fn(), post: vi.fn() },
}))

const mockedGet = vi.mocked(httpClient.get)
const mockedPost = vi.mocked(httpClient.post)

describe('notificationApi', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    mockedPost.mockReset()
  })

  it('전체 알림을 페이지 조건으로 조회한다', async () => {
    const page = notificationPage()
    mockedGet.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result: page },
    })

    await expect(getNotifications({ filter: 'ALL', page: 1, size: 20 })).resolves.toEqual(page)

    expect(mockedGet).toHaveBeenCalledWith('/v1/notifications', {
      params: { unreadOnly: false, page: 1, size: 20 },
    })
  })

  it('안 읽은 알림만 조회한다', async () => {
    mockedGet.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result: notificationPage() },
    })

    await getNotifications({ filter: 'UNREAD', page: 0 })

    expect(mockedGet).toHaveBeenCalledWith('/v1/notifications', {
      params: { unreadOnly: true, page: 0, size: 20 },
    })
  })

  it('안 읽은 개수는 별도 집계 API로 조회한다', async () => {
    const result = { unreadCount: 3 }
    mockedGet.mockResolvedValue({ data: { result } })
    await expect(getUnreadNotificationCount()).resolves.toEqual(result)
    expect(mockedGet).toHaveBeenCalledWith('/v1/notifications/unread-count')
  })

  it('이전 목록과 전체 읽음 응답도 새 참조 형식과 변경 건수로 변환한다', async () => {
    const base = {
      title: '알림',
      message: '확인해 주세요.',
      isRead: false,
      createdAt: '2026-09-02T10:00:00',
    }
    const result = {
      ...notificationPage(),
      totalElements: 2,
      content: [
        { ...base, notificationId: 7, type: 'NEW_CANDIDATE', searchCardId: 12, candidateId: 301 },
        { ...base, notificationId: 8, type: 'SEARCH_CLOSED', searchCardId: 12, candidateId: null },
      ],
    }
    mockedGet.mockResolvedValue({ data: { result } })
    const page = await getNotifications({ filter: 'ALL', page: 0 })
    expect(page.content).toMatchObject([
      { id: 7, referenceType: 'CANDIDATE', referenceId: 301 },
      { id: 8, referenceType: 'SEARCH_CARD', referenceId: 12 },
    ])
    mockedPost.mockResolvedValue({ data: { result: { readCount: 2 } } })
    await expect(markAllNotificationsRead()).resolves.toEqual({ updatedCount: 2 })
  })

  it('개별 알림 읽음을 요청한다', async () => {
    const result = { notificationId: 7, isRead: true as const }
    mockedPost.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result },
    })

    await expect(markNotificationRead(7)).resolves.toEqual(result)

    expect(mockedPost).toHaveBeenCalledWith('/v1/notifications/7/read')
  })

  it('전체 알림 읽음을 요청한다', async () => {
    const result = { updatedCount: 3 }
    mockedPost.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result },
    })

    await expect(markAllNotificationsRead()).resolves.toEqual(result)

    expect(mockedPost).toHaveBeenCalledWith('/v1/notifications/read-all')
  })
})

function notificationPage() {
  return {
    content: [],
    page: 0,
    size: 20,
    totalElements: 0,
    hasNext: false,
  }
}
