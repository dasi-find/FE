import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { startCandidateCheck } from '../features/candidate/api/candidateCheck'
import {
  closeSearchCard,
  deleteSearchCard,
  getSearchCard,
  markSearchCardFound,
  type SearchCardDetail,
} from '../features/searchCard/api/searchCardApi'
import { SearchCardDetailPage } from './SearchCardDetailPage'

vi.mock('../features/searchCard/api/searchCardApi', () => ({
  closeSearchCard: vi.fn(),
  deleteSearchCard: vi.fn(),
  getSearchCard: vi.fn(),
  markSearchCardFound: vi.fn(),
}))

const mockedCloseSearchCard = vi.mocked(closeSearchCard)
const mockedDeleteSearchCard = vi.mocked(deleteSearchCard)
const mockedGetSearchCard = vi.mocked(getSearchCard)
const mockedMarkSearchCardFound = vi.mocked(markSearchCardFound)

const searchCard: SearchCardDetail = {
  id: 12,
  itemName: '남색 카드지갑',
  status: 'ACTIVE',
  imageUrls: ['/wallet.jpg'],
  category: '지갑',
  colors: ['남색', '검정'],
  brand: '다시찾음',
  material: '가죽',
  featureDescription: '모서리에 작은 흠집이 있어요.',
  lostDate: '2026-08-17',
  lostStartTime: '14:00:00',
  lostEndTime: '15:30:00',
  lostLocation: {
    placeName: '판교역 인근',
    address: '경기도 성남시 분당구 판교역로',
    latitude: 37.3947,
    longitude: 127.1112,
    description: '1번 출구에서 카페로 이동했어요.',
  },
  analysis: {
    analysisId: 3,
    category: '지갑',
    itemName: '카드지갑',
    colors: ['남색'],
    brand: null,
    materials: ['가죽'],
    ocrText: null,
    features: ['사각형', '버튼 잠금'],
    modelVersion: 'v1',
  },
  searchExpiresAt: '2026-09-16T23:59:59',
  unreadCandidateCount: 2,
  bestCandidateScore: 82.4,
}

describe('SearchCardDetailPage', () => {
  beforeEach(() => {
    mockedCloseSearchCard.mockReset()
    mockedDeleteSearchCard.mockReset()
    mockedGetSearchCard.mockReset()
    mockedMarkSearchCardFound.mockReset()
  })

  it.each([
    [true, '동의함'],
    [false, '동의하지 않음'],
    [undefined, '설정 미확인'],
  ] as const)('첨부 사진의 분석 동의 상태를 구분한다 (%s)', async (consent, label) => {
    mockedGetSearchCard.mockResolvedValue({ ...searchCard, photoAnalysisConsent: consent })
    renderPage('/search-cards/12')
    expect((await screen.findByText('사진 분석')).closest('div')).toHaveTextContent(label)
  })

  it('수색카드 상세 정보와 후보 목록 링크를 표시한다', async () => {
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12')

    expect(await screen.findByRole('heading', { name: '남색 카드지갑' })).toBeInTheDocument()
    expect(mockedGetSearchCard).toHaveBeenCalledWith(12)
    expect(screen.getByText('82점')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '남색 카드지갑 대표 사진' })).toHaveAttribute(
      'src',
      '/wallet.jpg',
    )
    expect(screen.getByText('미확인 후보')).toBeInTheDocument()
    expect(screen.getByText('2개')).toBeInTheDocument()
    expect(screen.getByText('분석 색상')).toBeInTheDocument()
    expect(screen.getByText('모서리에 작은 흠집이 있어요.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /후보 목록 확인하기/ })).toHaveAttribute(
      'href',
      '/search-cards/12/candidates',
    )
    expect(screen.getByRole('link', { name: '수색카드 수정' })).toHaveAttribute(
      'href',
      '/search-cards/12/edit',
    )
    expect(screen.getByRole('button', { name: '수색 종료' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '물건을 찾았어요' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '수색카드 삭제' })).not.toBeInTheDocument()
  })

  it('현재 상세 응답의 사진과 분석 요약, 전체 후보 수를 표시한다', async () => {
    mockedGetSearchCard.mockResolvedValue({
      ...searchCard,
      imageUrls: undefined,
      images: [{ id: 5, imageUrl: '/current.jpg', imageType: 'ACTUAL' }],
      analysis: { features: ['흰색 스티치', '뒷면 얼룩'], modelVersion: 'v2' },
      candidateCount: 4,
      unreadCandidateCount: undefined,
    })
    renderPage('/search-cards/12')

    expect(await screen.findByRole('img', { name: '남색 카드지갑 대표 사진' })).toHaveAttribute(
      'src',
      '/current.jpg',
    )
    expect(screen.getByText('흰색 스티치 · 뒷면 얼룩')).toBeInTheDocument()
    expect(screen.queryByText('분석 색상')).not.toBeInTheDocument()
    expect(screen.getByText('전체 후보')).toBeInTheDocument()
    expect(screen.getByText('4개')).toBeInTheDocument()
    expect(screen.queryByText('미확인 후보')).not.toBeInTheDocument()
  })

  it('수정 후 저장한 특징과 텍스트 분석 당시의 설명을 구분한다', async () => {
    mockedGetSearchCard.mockResolvedValue({
      ...searchCard,
      analysis: { features: ['흰색 실', '밥과 은색 로고'], modelVersion: 'text-rules-v1' },
    })
    renderPage('/search-cards/12')

    expect(await screen.findByText('모서리에 작은 흠집이 있어요.')).toBeInTheDocument()
    expect(screen.getByText('입력 당시의 텍스트 분석 결과')).toBeInTheDocument()
    expect(screen.getByText('흰색 실밥과 은색 로고')).toBeInTheDocument()
  })

  it('직접 입력한 정보는 AI 분석으로 표시하지 않는다', async () => {
    mockedGetSearchCard.mockResolvedValue({
      ...searchCard,
      analysis: { features: [searchCard.featureDescription!], modelVersion: 'manual-v1' },
      matchingStatus: 'COMPLETED',
    })
    renderPage('/search-cards/12')

    expect(await screen.findByText('습득물 비교를 마쳤어요.')).toBeInTheDocument()
    expect(screen.getByText('모서리에 작은 흠집이 있어요.')).toBeInTheDocument()
    expect(screen.queryByText('AI 분석 결과')).not.toBeInTheDocument()
    expect(screen.queryByText('추출 특징')).not.toBeInTheDocument()
  })

  it('비교 실패와 재시도를 안내하고 대기 시간이 지나도 후보 없음으로 바꾸지 않는다', async () => {
    const client = new QueryClient()
    mockedGetSearchCard.mockResolvedValue({
      ...searchCard,
      matchingStatus: 'FAILED',
      candidateCount: 0,
      unreadCandidateCount: 0,
      bestCandidateScore: null,
    })
    vi.useFakeTimers()
    try {
      renderPage('/search-cards/12', undefined, client)
      await act(async () => vi.advanceTimersByTimeAsync(100))
      await act(async () => vi.advanceTimersByTimeAsync(180_000))
      expect(screen.getByRole('status')).toHaveTextContent('습득물 비교에 실패했어요.')
      expect(screen.getByRole('status')).toHaveTextContent('자동으로 다시 비교해요.')
      expect(screen.queryByText('0개')).not.toBeInTheDocument()
      expect(mockedGetSearchCard).toHaveBeenCalledTimes(9)
    } finally {
      client.clear()
      vi.useRealTimers()
    }
  })

  it('빈 사진 목록과 후보 0개를 표시한다', async () => {
    mockedGetSearchCard.mockResolvedValue({
      ...searchCard,
      imageUrls: undefined,
      images: [],
      analysis: { features: [], modelVersion: 'v2' },
      candidateCount: 0,
      unreadCandidateCount: undefined,
      bestCandidateScore: null,
    })
    renderPage('/search-cards/12')

    expect(await screen.findByText('0개')).toBeInTheDocument()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.getByText('—')).toBeInTheDocument()
  })

  it('후보를 기다리는 수색카드에서 확인 중 표시를 실제 건수와 점수로 갱신한다', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })
    client.setQueryData(['search-card', 12], {
      ...searchCard,
      unreadCandidateCount: undefined,
      candidateCount: 0,
      bestCandidateScore: null,
    })
    mockedGetSearchCard.mockResolvedValue({ ...searchCard, candidateCount: 2 })
    vi.useFakeTimers()
    try {
      startCandidateCheck(client, 12)
      renderPage('/search-cards/12', undefined, client)
      expect(screen.getByText('확인 중')).toBeInTheDocument()
      await act(async () => vi.advanceTimersByTimeAsync(1100))
      expect(screen.getByText('2개')).toBeInTheDocument()
      expect(screen.getByText('82점')).toBeInTheDocument()
      expect(screen.queryByText('확인 중')).not.toBeInTheDocument()
    } finally {
      vi.useRealTimers()
    }
  })

  it('찾은 방법을 고르고 확인하면 찾음 완료로 상태를 갱신한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    mockedMarkSearchCardFound.mockResolvedValue({
      searchCardId: 12,
      status: 'FOUND',
      closedAt: '2026-09-02T10:20:00',
    })
    renderPage('/search-cards/12')

    await user.click(await screen.findByRole('button', { name: '물건을 찾았어요' }))
    expect(screen.getByRole('dialog', { name: '물건을 찾았나요?' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '찾음 완료하기' })).toBeDisabled()
    await user.click(screen.getByRole('radio', { name: 'Refind 후보를 통해 찾음' }))
    await user.click(screen.getByRole('button', { name: '찾음 완료하기' }))

    expect(await screen.findByText('찾음')).toBeInTheDocument()
    expect(mockedMarkSearchCardFound).toHaveBeenCalledWith(12, 'FOUND_BY_RECOMMENDATION')
    expect(screen.queryByRole('button', { name: '물건을 찾았어요' })).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: '수색카드 삭제' })).toBeInTheDocument()
  })

  it.each(['CLOSED', 'FOUND'] as const)(
    '%s 처리 후 늦게 도착한 목록이 비교 중 상태를 복원하지 않는다',
    async (status) => {
      const user = userEvent.setup()
      mockedGetSearchCard.mockResolvedValue({ ...searchCard, matchingStatus: 'RUNNING' })
      const result = { searchCardId: 12, closedAt: '2026-09-02T10:20:00' }
      mockedCloseSearchCard.mockResolvedValue({ ...result, status: 'CLOSED' })
      mockedMarkSearchCardFound.mockResolvedValue({ ...result, status: 'FOUND' })
      const client = renderPage('/search-cards/12')
      const list = ['candidates', 12]
      const filtered = [...list, { includeExcluded: true }]
      const other = ['candidates', 13]
      const pending = {
        pages: [{ matchingStatus: 'RUNNING' }, { matchingStatus: 'FAILED' }],
        pageParams: [0, 1],
      }
      for (const key of [list, filtered, other]) client.setQueryData(key, pending)
      let respond!: (data: typeof pending) => void
      const oldRequest = client.prefetchQuery({
        queryKey: filtered,
        queryFn: () => new Promise<typeof pending>((resolve) => (respond = resolve)),
      })

      if (status === 'CLOSED') {
        await user.click(await screen.findByRole('button', { name: '수색 종료' }))
        await user.click(screen.getByRole('button', { name: '종료하기' }))
      } else {
        await user.click(await screen.findByRole('button', { name: '물건을 찾았어요' }))
        await user.click(screen.getByRole('radio', { name: '다른 방법으로 찾음' }))
        await user.click(screen.getByRole('button', { name: '찾음 완료하기' }))
      }
      await screen.findByText(status === 'CLOSED' ? '종료' : '찾음')
      respond(pending)
      await oldRequest
      expect(client.getQueryData(['candidate-check', 12])).toBeNull()
      expect(client.getQueryData(['search-card', 12])).toMatchObject({
        status,
        matchingStatus: 'INACTIVE',
      })
      for (const key of [list, filtered]) {
        expect(client.getQueryData(key)).toMatchObject({
          pages: [{ matchingStatus: 'INACTIVE' }, { matchingStatus: 'INACTIVE' }],
        })
        expect(client.getQueryState(key)?.isInvalidated).toBe(true)
      }
      expect(client.getQueryData(other)).toEqual(pending)
      expect(client.getQueryState(other)?.isInvalidated).toBe(false)
    },
  )

  it('수색 종료를 취소하면 상태를 바꾸지 않고 확인 창을 닫는다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12')

    await user.click(await screen.findByRole('button', { name: '수색 종료' }))
    await user.click(screen.getByRole('button', { name: '계속 수색하기' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(mockedCloseSearchCard).not.toHaveBeenCalled()
    expect(screen.getByText('수색 중')).toBeInTheDocument()
  })

  it.each([
    ['/home', '/home'],
    ['/notifications', '/notifications'],
    ['/other', '/search-cards'],
  ])('수색카드를 연 경로 %s에 맞게 돌아간다', async (from, expected) => {
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12', from)
    expect(await screen.findByRole('link', { name: /으로 돌아가기/ })).toHaveAttribute(
      'href',
      expected,
    )
  })

  it('찾음 완료 실패 후 다시 시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    mockedMarkSearchCardFound.mockRejectedValueOnce(new Error('처리 실패')).mockResolvedValueOnce({
      searchCardId: 12,
      status: 'FOUND',
      closedAt: '2026-09-02T10:20:00',
    })
    renderPage('/search-cards/12')

    await user.click(await screen.findByRole('button', { name: '물건을 찾았어요' }))
    await user.click(screen.getByRole('radio', { name: '다른 방법으로 찾음' }))
    await user.click(screen.getByRole('button', { name: '찾음 완료하기' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('찾음 완료를 처리하지 못했어요.')

    await user.click(screen.getByRole('button', { name: '찾음 완료하기' }))
    expect(await screen.findByText('찾음')).toBeInTheDocument()
    expect(mockedMarkSearchCardFound).toHaveBeenCalledTimes(2)
    expect(mockedMarkSearchCardFound).toHaveBeenLastCalledWith(12, 'FOUND_OTHER_WAY')
  })

  it('확인 후 수색을 종료하고 상세 상태를 갱신한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    mockedCloseSearchCard.mockResolvedValue({
      searchCardId: 12,
      status: 'CLOSED',
      closedAt: '2026-08-31T16:20:00',
    })
    renderPage('/search-cards/12')

    await user.click(await screen.findByRole('button', { name: '수색 종료' }))
    expect(screen.getByRole('dialog', { name: '수색을 종료할까요?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '종료하기' }))

    expect(await screen.findByText('종료')).toBeInTheDocument()
    expect(mockedCloseSearchCard).toHaveBeenCalledWith(12)
    expect(screen.queryByRole('button', { name: '수색 종료' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '수색카드 수정' })).not.toBeInTheDocument()
  })

  it('수색 종료 실패를 알리고 다시 시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    mockedCloseSearchCard.mockRejectedValueOnce(new Error('종료 실패')).mockResolvedValueOnce({
      searchCardId: 12,
      status: 'CLOSED',
      closedAt: '2026-08-31T16:20:00',
    })
    renderPage('/search-cards/12')

    await user.click(await screen.findByRole('button', { name: '수색 종료' }))
    await user.click(screen.getByRole('button', { name: '종료하기' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('수색을 종료하지 못했어요.')

    await user.click(screen.getByRole('button', { name: '종료하기' }))
    expect(await screen.findByText('종료')).toBeInTheDocument()
    expect(mockedCloseSearchCard).toHaveBeenCalledTimes(2)
  })

  it('종료된 수색카드를 삭제하면 후보와 알림 캐시를 제거하고 목록으로 이동한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue({ ...searchCard, status: 'CLOSED' })
    mockedDeleteSearchCard.mockResolvedValue(null)
    const client = renderPage('/search-cards/12')
    client.setQueryData(['candidates', 12], { pages: [] })
    client.setQueryData(['candidate', 301], { searchCardId: 12 })
    client.setQueryData(['notifications', 'ALL', 0], { content: [{ id: 7 }] })
    client.setQueryData(['notifications', 'UNREAD', 1], { content: [{ id: 8 }] })
    client.setQueryData(['notifications', 'unread-count'], { unreadCount: 1 })

    await user.click(await screen.findByRole('button', { name: '수색카드 삭제' }))
    expect(screen.getByRole('dialog', { name: '수색카드를 삭제할까요?' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '삭제하기' }))

    expect(await screen.findByText('수색카드 목록 화면')).toBeInTheDocument()
    expect(mockedDeleteSearchCard).toHaveBeenCalledWith(12)
    expect(client.getQueryData(['candidates', 12])).toBeUndefined()
    expect(client.getQueryData(['candidate', 301])).toBeUndefined()
    expect(client.getQueriesData({ queryKey: ['notifications'] })).toHaveLength(0)
  })

  it('수색카드 삭제 실패를 알리고 다시 시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue({ ...searchCard, status: 'EXPIRED' })
    mockedDeleteSearchCard.mockRejectedValueOnce(new Error('삭제 실패')).mockResolvedValueOnce(null)
    renderPage('/search-cards/12')

    await user.click(await screen.findByRole('button', { name: '수색카드 삭제' }))
    await user.click(screen.getByRole('button', { name: '삭제하기' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('수색카드를 삭제하지 못했어요.')

    await user.click(screen.getByRole('button', { name: '삭제하기' }))
    expect(await screen.findByText('수색카드 목록 화면')).toBeInTheDocument()
    expect(mockedDeleteSearchCard).toHaveBeenCalledTimes(2)
  })

  it('잘못된 수색카드 ID는 API를 호출하지 않고 목록 이동을 안내한다', () => {
    renderPage('/search-cards/not-a-number')

    expect(screen.getByRole('alert')).toHaveTextContent('잘못된 수색카드예요.')
    expect(screen.getByRole('link', { name: '목록으로 돌아가기' })).toHaveAttribute(
      'href',
      '/search-cards',
    )
    expect(mockedGetSearchCard).not.toHaveBeenCalled()
  })

  it('조회 실패 후 다시 시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard
      .mockRejectedValueOnce(new Error('조회 실패'))
      .mockResolvedValueOnce(searchCard)
    renderPage('/search-cards/12')

    expect(await screen.findByRole('alert')).toHaveTextContent('수색카드를 불러오지 못했어요.')
    await user.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByRole('heading', { name: '남색 카드지갑' })).toBeInTheDocument()
    expect(mockedGetSearchCard).toHaveBeenCalledTimes(2)
  })
})

function renderPage(initialEntry: string, from?: string, client?: QueryClient) {
  const queryClient =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: Infinity } },
    })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[{ pathname: initialEntry, state: { from } }]}>
        <Routes>
          <Route path="/search-cards/:searchCardId" element={<SearchCardDetailPage />} />
          <Route path="/search-cards" element={<p>수색카드 목록 화면</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return queryClient
}
