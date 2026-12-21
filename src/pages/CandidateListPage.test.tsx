import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { getCandidates, type CandidateSummary } from '../features/candidate/api/candidateApi'
import { CandidateListPage } from './CandidateListPage'

vi.mock('../features/candidate/api/candidateApi', () => ({ getCandidates: vi.fn() }))

const mockedGetCandidates = vi.mocked(getCandidates)

describe('CandidateListPage', () => {
  beforeEach(() => mockedGetCandidates.mockReset())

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
    expect(mockedGetCandidates).toHaveBeenCalledWith(12, 0)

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
      [12, 0],
      [12, 1],
      [12, 1],
    ])
  })

  it('후보가 없으면 재검색 안내를 보여준다', async () => {
    mockedGetCandidates.mockResolvedValue(pageOf([]))
    renderPage('/search-cards/12/candidates')

    expect(await screen.findByText('아직 찾은 후보가 없어요.')).toBeInTheDocument()
  })

  it.each(['/search-cards', '/search-cards/12'])(
    '수색 화면에서 진입한 경우 %s로 돌아간다',
    async (from) => {
      mockedGetCandidates.mockResolvedValue(pageOf([]))
      renderPage('/search-cards/12/candidates', from)
      expect(await screen.findByRole('link', { name: '이전 화면' })).toHaveAttribute('href', from)
    },
  )

  it('잘못된 카드 주소에서도 홈으로 돌아갈 수 있다', () => {
    renderPage('/search-cards/invalid/candidates')
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute('href', '/home')
    expect(screen.getByText('잘못된 수색카드예요.')).toBeInTheDocument()
    expect(mockedGetCandidates).not.toHaveBeenCalled()
  })
})

function renderPage(path: string, from?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[{ pathname: path, state: { from } }]}>
        <Routes>
          <Route path="/search-cards/:searchCardId/candidates" element={<CandidateListPage />} />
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
