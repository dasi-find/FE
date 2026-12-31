import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  MemoryRouter,
  parsePath,
  Route,
  Routes,
  useLocation,
  useNavigationType,
} from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/apiError'
import { getCandidates, type CandidateSummary } from '../features/candidate/api/candidateApi'
import { startCandidateCheck } from '../features/candidate/api/candidateCheck'
import { getSearchCard, type SearchCardDetail } from '../features/searchCard/api/searchCardApi'
import { CandidateListPage } from './CandidateListPage'

vi.mock('../features/candidate/api/candidateApi', () => ({ getCandidates: vi.fn() }))
vi.mock('../features/searchCard/api/searchCardApi', () => ({ getSearchCard: vi.fn() }))

const mockedGetCandidates = vi.mocked(getCandidates)

const excludedCandidate: CandidateSummary = {
  candidateId: 303,
  rank: null,
  itemName: '제외했던 지갑',
  color: null,
  foundDate: null,
  storagePlace: null,
  imageUrl: null,
  totalScore: 88,
  isNew: true,
  feedback: 'NOT_MINE',
  reasons: ['물품 분류가 같아요.'],
  evidenceCoverage: 0.5,
}

describe('CandidateListPage', () => {
  beforeEach(() => {
    mockedGetCandidates.mockReset()
    vi.mocked(getSearchCard).mockReset()
  })

  it('수색카드 후보를 적합도와 신규 표시와 함께 보여준다', async () => {
    mockedGetCandidates.mockResolvedValue(
      pageOf([
        {
          candidateId: 301,
          rank: 1,
          itemName: '검정색 반지갑',
          color: 'BLACK',
          foundDate: '2026-08-18',
          storagePlace: '분당경찰서',
          imageUrl: 'https://example.com/wallet.jpg',
          totalScore: 82,
          isNew: true,
          feedback: null,
          reasons: ['물품 종류가 유사합니다.'],
        },
        {
          candidateId: 302,
          rank: 2,
          itemName: '남색 지갑',
          color: 'NAVY',
          foundDate: '2026-08-19',
          storagePlace: '판교파출소',
          imageUrl: null,
          totalScore: 61,
          isNew: false,
          feedback: 'UNSURE',
          reasons: ['색상이 유사합니다.'],
        },
      ]),
    )

    renderPage('/search-cards/12/candidates')

    expect(await screen.findByText('남색 지갑')).toBeInTheDocument()
    expect(screen.getByText('검정색 반지갑').closest('a')).toHaveAttribute(
      'href',
      '/candidates/301',
    )
    expect(screen.getByLabelText('적합도 61점')).toBeInTheDocument()
    expect(screen.getByLabelText('적합도 82점')).toBeInTheDocument()
    expect(screen.getByText('적합도 높은 순')).toBeInTheDocument()
    expect(
      screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent),
    ).toEqual(['검정색 반지갑', '남색 지갑'])
    expect(screen.getByText('추천 2위').closest('a')).toHaveTextContent('남색 지갑')
    expect(screen.getByText('!')).toBeInTheDocument()
    expect(screen.getByText('확인 필요')).toBeInTheDocument()
    expect(screen.queryByText(/근거 충족도/)).not.toBeInTheDocument()
    expect(mockedGetCandidates).toHaveBeenCalledWith(12, 0, false)

    fireEvent.error(screen.getByRole('img', { name: '검정색 반지갑 습득물' }))
    expect(screen.getByRole('img', { name: '사진을 불러오지 못했어요.' })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: '등록된 사진 없음' })).toBeInTheDocument()
  })

  it('처음 5개를 보여주고 더 보기 실패 시 기존 후보를 유지한 채 다음 페이지를 재시도한다', async () => {
    const user = userEvent.setup()
    const items = Array.from({ length: 6 }, (_, index) => ({
      candidateId: 301 + index,
      rank: index + 1,
      itemName: `지갑 ${index + 1}`,
      color: null,
      foundDate: '2026-08-18',
      storagePlace: '분당경찰서',
      imageUrl: null,
      totalScore: 95 - index * 10,
      isNew: false,
      feedback: null,
      reasons: [],
    }))
    mockedGetCandidates
      .mockResolvedValueOnce(pageOf(items, 0))
      .mockRejectedValueOnce(new Error('다음 페이지 오류'))
      .mockResolvedValueOnce(pageOf(items, 1))

    renderPage('/search-cards/12/candidates')
    expect(await screen.findByText('발견한 후보 6개')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    expect(mockedGetCandidates).toHaveBeenCalledTimes(1)
    await user.click(screen.getByRole('button', { name: '후보 더 보기' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('다음 후보를 불러오지 못했어요.')
    expect(screen.getAllByRole('listitem')).toHaveLength(5)
    await user.click(screen.getByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('지갑 6')).toBeInTheDocument()
    expect(screen.getByLabelText('적합도 45점')).toBeInTheDocument()
    expect(screen.getAllByRole('listitem')).toHaveLength(6)
    expect(screen.queryByRole('button', { name: '후보 더 보기' })).not.toBeInTheDocument()
    expect(mockedGetCandidates.mock.calls).toEqual([
      [12, 0, false],
      [12, 1, false],
      [12, 1, false],
    ])
  })

  it('후보가 없으면 재검색 안내를 보여준다', async () => {
    mockedGetCandidates.mockResolvedValue(pageOf([]))
    renderPage('/search-cards/12/candidates')

    expect(await screen.findByText('아직 표시할 후보가 없어요.')).toBeInTheDocument()
    expect(getSearchCard).not.toHaveBeenCalled()
  })

  it.each([
    ['QUEUED', '습득물 비교를 기다리고 있어요.'],
    ['RUNNING', '경찰 습득물과 비교하고 있어요.'],
    ['NO_CANDIDATES', '비교를 마쳤지만 아직 추천 후보가 없어요.'],
    ['FAILED', '습득물 비교에 실패했어요.'],
    ['UNKNOWN', '최근 비교 상태를 확인할 수 없어요.'],
  ] as const)('후보가 비어 있어도 %s 상태에 맞게 안내한다', async (matchingStatus, message) => {
    mockedGetCandidates.mockResolvedValue({ ...pageOf([]), matchingStatus })
    renderPage('/search-cards/12/candidates')
    expect(await screen.findByText(message)).toBeInTheDocument()
    expect(screen.queryByText('아직 표시할 후보가 없어요.')).not.toBeInTheDocument()
    if (matchingStatus === 'NO_CANDIDATES') {
      expect(screen.getByRole('status')).toHaveTextContent('제외한 후보')
    }
  })

  it('비교 실패 시 확인 가능한 기존 후보와 재시도 안내를 함께 표시한다', async () => {
    mockedGetCandidates.mockResolvedValue({
      ...pageOf([excludedCandidate]),
      matchingStatus: 'FAILED',
    })
    renderPage('/search-cards/12/candidates?includeExcluded=true')
    expect(await screen.findByText('제외했던 지갑')).toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('자동으로 다시 비교해요.')
  })

  it('직접 진입한 후보 목록에서 서버 상태가 대기 중이면 다시 확인하고 완료 시 멈춘다', async () => {
    const client = new QueryClient()
    mockedGetCandidates
      .mockResolvedValueOnce({ ...pageOf([]), matchingStatus: 'QUEUED' })
      .mockResolvedValue({ ...pageOf([]), matchingStatus: 'NO_CANDIDATES' })
    vi.mocked(getSearchCard).mockResolvedValue({
      id: 12,
      status: 'ACTIVE',
      candidateCount: 0,
      matchingStatus: 'NO_CANDIDATES',
    } as SearchCardDetail)
    vi.useFakeTimers()
    try {
      renderPage('/search-cards/12/candidates', undefined, client)
      await act(async () => vi.advanceTimersByTimeAsync(100))
      expect(screen.getByRole('status')).toHaveTextContent('습득물 비교를 기다리고 있어요.')
      await act(async () => vi.advanceTimersByTimeAsync(90_000))
      expect(screen.getByRole('status')).toHaveTextContent(
        '비교를 마쳤지만 아직 추천 후보가 없어요.',
      )
      expect(getSearchCard).toHaveBeenCalledOnce()
      expect(mockedGetCandidates).toHaveBeenCalledTimes(2)
    } finally {
      client.clear()
      vi.useRealTimers()
    }
  })

  it('추천이 없어도 제외한 후보를 열고 목록 주소와 이전 화면을 상세에 전달한다', async () => {
    const user = userEvent.setup()
    mockedGetCandidates
      .mockResolvedValueOnce(pageOf([]))
      .mockResolvedValueOnce(pageOf([excludedCandidate]))
    renderPage('/search-cards/12/candidates', '/search-cards/12')

    expect(await screen.findByText('아직 표시할 후보가 없어요.')).toBeInTheDocument()
    const filter = screen.getByRole('switch', { name: '제외한 후보 포함' })
    expect(filter).not.toBeChecked()
    await user.click(filter)

    const excluded = await screen.findByRole('link', { name: /제외했던 지갑/ })
    expect(filter).toBeChecked()
    expect(mockedGetCandidates).toHaveBeenLastCalledWith(12, 0, true)
    expect(screen.getByTestId('route')).toHaveTextContent(
      'REPLACE /search-cards/12/candidates?includeExcluded=true',
    )
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute(
      'href',
      '/search-cards/12',
    )
    expect(excluded).toHaveTextContent('제외한 후보')
    expect(excluded).not.toHaveTextContent('추천')
    expect(screen.queryByLabelText('새 후보')).not.toBeInTheDocument()
    expect(excluded).toHaveTextContent('보관기관 정보 없음')
    expect(excluded).toHaveTextContent('물품 분류가 같아요.')
    expect(excluded).toHaveTextContent('근거 충족도 50%')
    await user.click(excluded)
    expect(screen.getByTestId('route')).toHaveTextContent(
      'PUSH /candidates/303 /search-cards/12/candidates?includeExcluded=true /search-cards/12',
    )
  })

  it('포함 상태의 페이지를 적합도 순으로 함께 표시하고 기본 목록과 캐시를 구분한다', async () => {
    const user = userEvent.setup()
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } })
    const visible = Array.from({ length: 5 }, (_, index): CandidateSummary => ({
      ...excludedCandidate,
      candidateId: 400 + index,
      rank: index + 1,
      itemName: `추천 지갑 ${index + 1}`,
      totalScore: 85 - index,
      feedback: null,
      evidenceCoverage: 0,
    }))
    const all = [excludedCandidate, ...visible]
    mockedGetCandidates.mockImplementation(async (_, page, includeExcluded) =>
      pageOf(includeExcluded ? all : visible, page),
    )
    renderPage('/search-cards/12/candidates?includeExcluded=true', '/search-cards', client)

    await user.click(await screen.findByRole('button', { name: '후보 더 보기' }))
    expect(await screen.findByText('추천 지갑 5')).toBeInTheDocument()
    expect(screen.getByText('추천 1위').closest('a')).toHaveTextContent('추천 지갑 1')
    expect(screen.getByText('추천 1위').closest('a')).toHaveTextContent('근거 충족도 0%')
    expect(screen.getAllByLabelText('새 후보')).toHaveLength(5)
    expect(screen.getAllByRole('heading', { level: 2 })[0]).toHaveTextContent('제외했던 지갑')
    const filter = screen.getByRole('switch', { name: '제외한 후보 포함' })
    expect(filter).toBeChecked()
    await user.click(filter)
    expect(await screen.findByText('발견한 후보 5개')).toBeInTheDocument()
    expect(screen.queryByText('제외했던 지갑')).not.toBeInTheDocument()
    expect(screen.getByTestId('route')).toHaveTextContent(
      'REPLACE /search-cards/12/candidates /search-cards',
    )
    expect(client.getQueryData(['candidates', 12])).toBeDefined()
    expect(client.getQueryData(['candidates', 12, { includeExcluded: true }])).toBeDefined()
    expect(mockedGetCandidates.mock.calls).toEqual([
      [12, 0, true],
      [12, 1, true],
      [12, 0, false],
    ])
  })

  it.each([0, 2000])(
    '후보가 생기면 매칭 전 목록 응답이 %dms 걸려도 새 후보를 표시한다',
    async (delay) => {
      const client = new QueryClient()
      const item: CandidateSummary = {
        candidateId: 301,
        rank: 1,
        itemName: '남색 카드지갑',
        color: '남색',
        foundDate: '2026-08-18',
        storagePlace: '분당경찰서',
        imageUrl: null,
        totalScore: 86,
        isNew: true,
        feedback: null,
        reasons: [],
      }
      vi.mocked(getSearchCard).mockResolvedValue({
        id: 12,
        status: 'ACTIVE',
        candidateCount: 1,
      } as SearchCardDetail)
      mockedGetCandidates
        .mockImplementationOnce(
          () => new Promise((resolve) => setTimeout(() => resolve(pageOf([])), delay)),
        )
        .mockResolvedValueOnce(pageOf([item]))
      vi.useFakeTimers()
      try {
        startCandidateCheck(client, 12)
        renderPage('/search-cards/12/candidates', undefined, client)
        await act(async () => vi.advanceTimersByTimeAsync(100))
        if (delay === 0) {
          expect(screen.getByRole('status')).toHaveTextContent('비슷한 후보를 확인하고 있어요.')
        } else {
          expect(screen.getByLabelText('후보를 불러오는 중')).toBeInTheDocument()
        }
        await act(async () => vi.advanceTimersByTimeAsync(2100))
        expect(screen.getByRole('heading', { name: '남색 카드지갑' })).toBeInTheDocument()
        expect(mockedGetCandidates).toHaveBeenCalledTimes(2)
      } finally {
        vi.useRealTimers()
      }
    },
  )

  it.each(['/search-cards', '/search-cards/12'])(
    '수색 화면에서 진입한 경우 %s로 돌아간다',
    async (from) => {
      mockedGetCandidates.mockResolvedValue(pageOf([]))
      renderPage('/search-cards/12/candidates', from)
      expect(await screen.findByRole('link', { name: '이전 화면' })).toHaveAttribute('href', from)
    },
  )

  it.each(['invalid', '0', '-2', '1e2', '0x1', '9007199254740992'])(
    '잘못된 카드 주소 %s에서는 목록으로 안내한다',
    (id) => {
      renderPage(`/search-cards/${id}/candidates`)
      expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute('href', '/home')
      expect(screen.getByText('잘못된 수색카드예요.')).toBeInTheDocument()
      expect(screen.getByRole('link', { name: '내 수색카드 보기' })).toHaveAttribute(
        'href',
        '/search-cards',
      )
      expect(mockedGetCandidates).not.toHaveBeenCalled()
    },
  )

  it.each([403, 404, 410])(
    '카드를 열 수 없으면 다시 시도 대신 내 수색카드로 안내한다 (%i)',
    async (status) => {
      mockedGetCandidates.mockRejectedValue(new ApiError('비공개 응답', 'COMMON4041', status))
      renderPage('/search-cards/12/candidates')
      expect(await screen.findByRole('link', { name: '내 수색카드 보기' })).toHaveAttribute(
        'href',
        '/search-cards',
      )
      expect(screen.queryByText('비공개 응답')).not.toBeInTheDocument()
      expect(screen.queryByRole('switch')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
      expect(mockedGetCandidates).toHaveBeenCalledTimes(1)
    },
  )

  it('재조회에서 수색카드가 사라지면 보관 중이던 목록과 수색카드 정보를 다시 쓰지 않는다', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    client.setQueryData(['search-cards', 'ALL', 0], { content: [{ id: 12 }] })
    client.setQueryData(['search-card', 12], { id: 12 })
    mockedGetCandidates
      .mockResolvedValueOnce(pageOf([excludedCandidate]))
      .mockRejectedValueOnce(new ApiError('삭제됨', 'COMMON4041', 404))
    renderPage('/search-cards/12/candidates?includeExcluded=true', '/search-cards/12', client)
    await screen.findByText('제외했던 지갑')
    await act(async () => {
      await client.invalidateQueries({ queryKey: ['candidates', 12] })
    })
    await screen.findByRole('link', { name: '내 수색카드 보기' })
    expect(screen.queryByText('제외했던 지갑')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute('href', '/search-cards')
    expect(client.getQueryData(['search-card', 12])).toBeUndefined()
    expect(client.getQueryData(['search-cards', 'ALL', 0])).toBeUndefined()
  })

  it('더 보기 중 카드를 볼 수 없게 되면 첫 페이지도 숨긴다', async () => {
    const user = userEvent.setup()
    mockedGetCandidates
      .mockResolvedValueOnce({ ...pageOf([excludedCandidate]), hasNext: true })
      .mockRejectedValueOnce(new ApiError('권한 없음', 'COMMON4031', 403))
    renderPage('/search-cards/12/candidates?includeExcluded=true')
    await user.click(await screen.findByRole('button', { name: '후보 더 보기' }))
    await screen.findByRole('link', { name: '내 수색카드 보기' })
    expect(screen.queryByText('제외했던 지갑')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
  })

  it('일시적인 목록 조회 실패는 직접 재시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetCandidates
      .mockRejectedValueOnce(new ApiError('서버 오류', 'COMMON5001', 500))
      .mockResolvedValueOnce(pageOf([]))
    renderPage('/search-cards/12/candidates')
    await user.click(await screen.findByRole('button', { name: '다시 시도' }))
    expect(await screen.findByText('아직 표시할 후보가 없어요.')).toBeInTheDocument()
    expect(mockedGetCandidates).toHaveBeenCalledTimes(2)
  })
})

function RouteState() {
  const { pathname, search, state } = useLocation()
  const action = useNavigationType()
  return (
    <div data-testid="route">
      {action} {pathname}
      {search} {state?.from} {state?.listBackTo}
    </div>
  )
}

function renderPage(path: string, from?: string, client?: QueryClient) {
  const queryClient =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[{ ...parsePath(path), state: { from } }]}>
        <RouteState />
        <Routes>
          <Route path="/search-cards/:searchCardId/candidates" element={<CandidateListPage />} />
          <Route path="/candidates/:candidateId" element={null} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
}

function pageOf(items: CandidateSummary[], page = 0) {
  const size = 5
  const end = (page + 1) * size
  return {
    content: items.slice(page * size, end),
    page,
    size,
    totalElements: items.length,
    hasNext: end < items.length,
  }
}
