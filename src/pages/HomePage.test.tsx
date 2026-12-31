import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clearAccessToken } from '../api/accessTokenStore'
import { saveAuthSession } from '../features/auth/model/authSessionStore'
import { getHomeSummary, type HomeSummary } from '../features/home/api/homeApi'
import { HomePage } from './HomePage'

vi.mock('../features/home/api/homeApi', () => ({ getHomeSummary: vi.fn() }))

vi.mock('../features/candidate/api/candidateApi', () => ({
  getCandidateDetail: vi.fn().mockRejectedValue(new Error('사진 없음')),
}))

const mockedGetHomeSummary = vi.mocked(getHomeSummary)

const populatedHome: HomeSummary = {
  activeSearchCards: [
    {
      id: 12,
      itemName: '남색 카드지갑',
      status: 'ACTIVE',
      daysRemaining: 21,
      lostDate: '2026-08-17',
      lostPlaceName: '판교역 인근',
      bestCandidateScore: 82,
    },
  ],
  newCandidates: [
    {
      id: 301,
      searchCardId: 12,
      itemName: '검정색 반지갑',
      storagePlace: '분당경찰서',
      totalScore: 82,
      isNew: true,
    },
  ],
  unreadNotificationCount: 2,
}

describe('HomePage', () => {
  beforeEach(() => {
    clearAccessToken()
    mockedGetHomeSummary.mockReset()
    saveAuthSession({
      user: { id: 7, email: 'hello@example.com', name: '민준' },
      accessToken: 'access-token',
      accessTokenExpiresInSeconds: 1800,
    })
  })

  it('사용자와 진행 중인 수색 및 새로운 후보를 표시한다', async () => {
    mockedGetHomeSummary.mockResolvedValue(populatedHome)
    renderHome()

    expect(screen.getByText('안녕하세요, 민준님')).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: '새로운 후보가 있어요' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '새 수색' })).toHaveAttribute(
      'href',
      '/search-cards/new',
    )
    expect(screen.getByRole('link', { name: '내 정보' })).toHaveAttribute('href', '/profile')
    expect(screen.getByText('남색 카드지갑').closest('a')).toHaveAttribute(
      'href',
      '/search-cards/12',
    )
    expect(screen.getByText('후보 보기').closest('a')).toHaveAttribute(
      'href',
      '/search-cards/12/candidates',
    )
    expect(screen.getByText('8월 17일 · 판교역 인근')).toBeInTheDocument()
    expect(screen.getByLabelText('새 후보')).toBeInTheDocument()
    expect(await screen.findByLabelText('등록된 사진 없음')).toBeInTheDocument()
    expect(screen.getByText('검정색 반지갑').closest('a')).toHaveAttribute(
      'href',
      '/candidates/301',
    )
    expect(screen.getByRole('link', { name: '알림' })).toHaveAccessibleDescription(
      '읽지 않은 알림 2개',
    )
    expect(screen.getByRole('link', { name: /알림/ })).toHaveAttribute('href', '/notifications')
  })

  it('비교 중인 카드를 후보 없음과 구분하고 한 화면에서 제한된 횟수만 갱신한다', async () => {
    mockedGetHomeSummary.mockResolvedValue({
      ...populatedHome,
      activeSearchCards: [
        {
          ...populatedHome.activeSearchCards[0],
          bestCandidateScore: null,
          matchingStatus: 'RUNNING',
        },
      ],
      newCandidates: [],
    })
    vi.useFakeTimers()
    try {
      renderHome()
      await act(async () => vi.advanceTimersByTimeAsync(100))
      expect(screen.getByText('비교 중')).toBeInTheDocument()
      expect(screen.queryByText('아직 후보가 없어요')).not.toBeInTheDocument()
      await act(async () => vi.advanceTimersByTimeAsync(180_000))
      expect(mockedGetHomeSummary).toHaveBeenCalledTimes(6)
    } finally {
      vi.useRealTimers()
    }
  })

  it('모든 비교가 실패했다면 수색 진행 안내 대신 재시도 안내를 표시한다', async () => {
    mockedGetHomeSummary.mockResolvedValue({
      ...populatedHome,
      activeSearchCards: [{ ...populatedHome.activeSearchCards[0], matchingStatus: 'FAILED' }],
      newCandidates: [],
    })
    renderHome()
    expect(await screen.findByText('습득물 비교에 실패했어요.')).toBeInTheDocument()
    expect(screen.getByText(/자동으로 다시 비교해요/)).toBeInTheDocument()
    expect(screen.queryByText('계속 수색하고 있어요')).not.toBeInTheDocument()
  })

  it('수색과 후보가 없을 때 다음 행동을 안내한다', async () => {
    mockedGetHomeSummary.mockResolvedValue({
      activeSearchCards: [],
      newCandidates: [],
      unreadNotificationCount: 0,
    })
    renderHome()

    expect(await screen.findByRole('link', { name: '잃어버린 물건 등록' })).toHaveAttribute(
      'href',
      '/search-cards/new',
    )
    expect(screen.queryByRole('link', { name: '새 수색' })).not.toBeInTheDocument()
    expect(screen.getByAltText('')).toHaveAttribute('src', '/refind-mark.svg')
  })

  it('미확인 후보 중 적합도가 가장 높은 후보를 먼저 보여준다', async () => {
    const candidate = populatedHome.newCandidates[0]
    mockedGetHomeSummary.mockResolvedValue({
      ...populatedHome,
      newCandidates: [
        candidate,
        { ...candidate, id: 302, totalScore: 94 },
        { ...candidate, id: 303, totalScore: 99, isNew: false },
      ],
    })
    renderHome()
    expect((await screen.findByText('후보 확인하기')).closest('a')).toHaveAttribute(
      'href',
      '/candidates/302',
    )
  })

  it('새 후보가 없으면 진행 상황과 기존 후보 보기만 표시한다', async () => {
    mockedGetHomeSummary.mockResolvedValue({ ...populatedHome, newCandidates: [] })
    renderHome()
    expect(await screen.findByText('계속 수색하고 있어요')).toBeInTheDocument()
    expect(screen.getByText('후보 보기')).toBeInTheDocument()
    expect(screen.queryByText('후보 확인하기')).not.toBeInTheDocument()
  })

  it('조회 실패 후 다시 시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetHomeSummary
      .mockRejectedValueOnce(new Error('서버에 연결할 수 없습니다.'))
      .mockResolvedValueOnce(populatedHome)
    renderHome()

    expect(await screen.findByRole('alert')).toHaveTextContent('서버에 연결할 수 없습니다.')
    await user.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByText('남색 카드지갑')).toBeInTheDocument()
    expect(mockedGetHomeSummary).toHaveBeenCalledTimes(2)
  })
})

function renderHome() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}
