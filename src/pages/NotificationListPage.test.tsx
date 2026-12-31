import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/apiError'
import {
  getNotifications,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from '../features/notification/api/notificationApi'
import { NotificationListPage } from './NotificationListPage'

vi.mock('../features/notification/api/notificationApi', () => ({
  getNotifications: vi.fn(),
  getUnreadNotificationCount: vi.fn(),
  markAllNotificationsRead: vi.fn(),
  markNotificationRead: vi.fn(),
}))

const mockedGetUnreadCount = vi.mocked(getUnreadNotificationCount)
const mockedGetNotifications = vi.mocked(getNotifications)
const mockedMarkAllNotificationsRead = vi.mocked(markAllNotificationsRead)
const mockedMarkNotificationRead = vi.mocked(markNotificationRead)

describe('NotificationListPage', () => {
  beforeEach(() => {
    mockedGetNotifications.mockReset()
    mockedGetUnreadCount.mockReset().mockResolvedValue({ unreadCount: 3 })
    mockedMarkAllNotificationsRead.mockReset()
    mockedMarkNotificationRead.mockReset()
  })

  it('알림과 안 읽은 개수를 표시하고 관련 화면으로 연결한다', async () => {
    mockedGetNotifications.mockResolvedValue(populatedPage())
    renderPage()

    expect(
      await screen.findByRole('heading', { name: '새로운 후보가 있어요.' }),
    ).toBeInTheDocument()
    expect(screen.getByLabelText('안 읽은 알림 3개')).toHaveTextContent('3')
    expect(screen.getByRole('button', { name: '안 읽음' })).toHaveAccessibleDescription(
      '안 읽은 알림 3개',
    )
    expect(screen.getByLabelText('안 읽은 알림')).toBeInTheDocument()
    expect(screen.getByText('새로운 후보가 있어요.').closest('a')).toHaveAttribute(
      'href',
      '/candidates/301',
    )
    expect(screen.getByRole('link', { name: '알림' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByRole('link', { name: '홈' })).toHaveAttribute('href', '/home')
    expect(screen.getByRole('button', { name: '전체' })).toHaveAttribute('aria-pressed', 'true')
  })

  it.each(['SEARCH_EXPIRING', 'SEARCH_EXPIRED'] as const)(
    '%s 알림에서 참조한 수색카드로 연결한다',
    async (type) => {
      const page = populatedPage()
      mockedGetNotifications.mockResolvedValue({
        ...page,
        content: [
          {
            ...page.content[0],
            id: 8,
            type,
            title: '수색 기한 안내',
            referenceType: 'SEARCH_CARD',
            referenceId: 12,
          },
        ],
      })
      renderPage()
      expect(await screen.findByRole('link', { name: /수색 기한 안내/ })).toHaveAttribute(
        'href',
        '/search-cards/12',
      )
    },
  )

  it('시스템 알림은 읽음만 처리하고 참조가 잘못된 알림은 이동하지 않는다', async () => {
    const user = userEvent.setup()
    const page = populatedPage()
    mockedGetNotifications.mockResolvedValue({
      ...page,
      content: [
        {
          ...page.content[0],
          id: 9,
          type: 'SYSTEM',
          title: '점검 안내',
          referenceType: null,
          referenceId: null,
        },
        { ...page.content[0], id: 8, type: 'SEARCH_EXPIRING', title: '잘못된 참조', isRead: true },
      ],
    })
    mockedMarkNotificationRead.mockResolvedValue({ notificationId: 9, isRead: true })
    renderPage()
    const system = await screen.findByRole('button', { name: /점검 안내/ })
    expect(screen.getByText('잘못된 참조').closest('a')).toBeNull()
    await user.click(system)
    expect(mockedMarkNotificationRead).toHaveBeenCalledWith(9)
    expect(screen.getByText('서비스 안내')).toBeInTheDocument()
    expect(screen.queryByText('후보 상세 화면')).not.toBeInTheDocument()
  })

  it('안 읽음 필터와 다음 페이지 이동을 지원한다', async () => {
    const user = userEvent.setup()
    mockedGetNotifications.mockResolvedValue(populatedPage())
    renderPage()

    await screen.findByText('새로운 후보가 있어요.')
    await user.click(screen.getByRole('button', { name: '안 읽음' }))
    expect(screen.getByRole('button', { name: '안 읽음' })).toHaveAttribute('aria-pressed', 'true')
    await waitFor(() =>
      expect(mockedGetNotifications).toHaveBeenCalledWith({ filter: 'UNREAD', page: 0 }),
    )

    await user.click(screen.getByRole('button', { name: '다음' }))
    await waitFor(() =>
      expect(mockedGetNotifications).toHaveBeenCalledWith({ filter: 'UNREAD', page: 1 }),
    )
    expect(screen.getByText('2페이지')).toBeInTheDocument()
  })

  it('안 읽은 알림이 없으면 필터와 빈 목록 상태를 유지한다', async () => {
    const user = userEvent.setup()
    mockedGetUnreadCount.mockResolvedValue({ unreadCount: 0 })
    mockedGetNotifications.mockResolvedValue({
      ...populatedPage(),
      content: [],
      totalElements: 0,
      hasNext: false,
    })
    renderPage()
    await user.click(screen.getByRole('button', { name: '안 읽음' }))
    expect(await screen.findByText('안 읽은 알림이 없어요.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '모두 읽음' })).toBeDisabled()
    expect(screen.queryByRole('navigation', { name: '알림 페이지' })).not.toBeInTheDocument()
  })

  it('조회 실패 후 다시 시도할 수 있다', async () => {
    const user = userEvent.setup()
    let listRequestCount = 0
    mockedGetNotifications.mockImplementation(async () => {
      listRequestCount += 1
      if (listRequestCount === 1) throw new Error('조회 실패')
      return populatedPage()
    })
    renderPage()

    expect(await screen.findByRole('alert')).toHaveTextContent('알림을 불러오지 못했어요.')
    await user.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('새로운 후보가 있어요.')).toBeInTheDocument()
  })

  it('안 읽은 알림을 읽음 처리한 뒤 관련 후보로 이동한다', async () => {
    const user = userEvent.setup()
    mockedGetNotifications.mockResolvedValue(populatedPage())
    mockedMarkNotificationRead.mockResolvedValue({
      notificationId: 7,
      isRead: true,
    })
    renderPage()

    await user.click(await screen.findByRole('link', { name: /새로운 후보가 있어요/ }))

    expect(mockedMarkNotificationRead).toHaveBeenCalledWith(7)
    expect(await screen.findByText('후보 상세 화면')).toBeInTheDocument()
  })

  it.each([404, 410])(
    '목록을 연 뒤 후보 알림이 사라져도 상세로 이동하고 알림을 갱신한다 (%i)',
    async (status) => {
      const user = userEvent.setup()
      mockedGetNotifications.mockResolvedValue(populatedPage())
      mockedMarkNotificationRead.mockRejectedValue(
        new ApiError('사라진 알림', 'COMMON4041', status),
      )
      const client = renderPage()
      client.setQueryData(['home-summary'], { unreadNotificationCount: 3 })

      await user.click(await screen.findByRole('link', { name: /새로운 후보가 있어요/ }))
      expect(await screen.findByText('후보 상세 화면')).toBeInTheDocument()
      expect(mockedMarkNotificationRead).toHaveBeenCalledTimes(1)
      expect(mockedGetNotifications).toHaveBeenCalledTimes(2)
      expect(mockedGetUnreadCount).toHaveBeenCalledTimes(2)
      expect(client.getQueryState(['home-summary'])?.isInvalidated).toBe(true)
    },
  )

  it('알림을 누른 뒤 홈으로 이동하면 늦은 404 응답이 화면을 바꾸지 않는다', async () => {
    const user = userEvent.setup()
    let rejectRead!: (error: ApiError) => void
    mockedGetNotifications.mockResolvedValue(populatedPage())
    mockedMarkNotificationRead.mockImplementation(
      () =>
        new Promise((_, reject) => {
          rejectRead = reject
        }),
    )
    renderPage()
    await user.click(await screen.findByRole('link', { name: /새로운 후보가 있어요/ }))
    await user.click(screen.getByRole('link', { name: '홈' }))
    await screen.findByText('홈 화면')
    await act(async () => rejectRead(new ApiError('삭제됨', 'COMMON4041', 404)))
    expect(screen.getByText('홈 화면')).toBeInTheDocument()
  })

  it('읽음 권한이 없으면 참조한 후보를 열지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetNotifications.mockResolvedValue(populatedPage())
    mockedMarkNotificationRead.mockRejectedValue(new ApiError('권한 없음', 'COMMON4031', 403))
    renderPage()
    await user.click(await screen.findByRole('link', { name: /새로운 후보가 있어요/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent('읽음 처리에 실패했어요.')
    expect(screen.queryByText('후보 상세 화면')).not.toBeInTheDocument()
  })

  it('개별 읽음 처리 실패 후 알림을 다시 눌러 재시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetNotifications.mockResolvedValue(populatedPage())
    mockedMarkNotificationRead.mockRejectedValueOnce(new Error('읽음 실패')).mockResolvedValueOnce({
      notificationId: 7,
      isRead: true,
    })
    renderPage()

    const notificationLink = await screen.findByRole('link', { name: /새로운 후보가 있어요/ })
    await user.click(notificationLink)
    expect(await screen.findByRole('alert')).toHaveTextContent('읽음 처리에 실패했어요.')

    await user.click(notificationLink)
    expect(await screen.findByText('후보 상세 화면')).toBeInTheDocument()
    expect(mockedMarkNotificationRead).toHaveBeenCalledTimes(2)
  })

  it('전체 알림을 읽음 처리하고 배지를 갱신한다', async () => {
    const user = userEvent.setup()
    let hasUnread = true
    mockedGetUnreadCount.mockImplementation(async () => ({ unreadCount: hasUnread ? 3 : 0 }))
    mockedGetNotifications.mockImplementation(async () => {
      return hasUnread ? populatedPage() : { ...populatedPage(), content: [] }
    })
    mockedMarkAllNotificationsRead.mockImplementation(async () => {
      hasUnread = false
      return { updatedCount: 3 }
    })
    renderPage()

    await screen.findByText('새로운 후보가 있어요.')
    await user.click(screen.getByRole('button', { name: '모두 읽음' }))

    expect(await screen.findByText('알림 3개를 읽음 처리했어요.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('안 읽은 알림 0개')).toHaveTextContent('0'))
    expect(mockedMarkAllNotificationsRead).toHaveBeenCalledTimes(1)
  })
})

function renderPage() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/notifications']}>
        <Routes>
          <Route path="/home" element={<p>홈 화면</p>} />
          <Route path="/notifications" element={<NotificationListPage />} />
          <Route path="/candidates/:candidateId" element={<p>후보 상세 화면</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return queryClient
}

function populatedPage() {
  return {
    content: [
      {
        id: 7,
        type: 'NEW_CANDIDATE' as const,
        title: '새로운 후보가 있어요.',
        message: '남색 카드지갑과 비슷한 습득물이 등록됐어요.',
        isRead: false,
        createdAt: '2026-09-02T09:30:00',
        referenceType: 'CANDIDATE' as const,
        referenceId: 301,
      },
    ],
    page: 0,
    size: 20,
    totalElements: 21,
    hasNext: true,
  }
}
