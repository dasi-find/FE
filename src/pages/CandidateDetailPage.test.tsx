import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/apiError'
import {
  clearCandidateFeedback,
  getCandidateDetail,
  markCandidateViewed,
  submitCandidateFeedback,
  type CandidateDetail,
} from '../features/candidate/api/candidateApi'
import { CandidateDetailPage } from './CandidateDetailPage'

vi.mock('../features/candidate/api/candidateApi', () => ({
  clearCandidateFeedback: vi.fn(),
  getCandidateDetail: vi.fn(),
  markCandidateViewed: vi.fn(),
  submitCandidateFeedback: vi.fn(),
}))

const mockedGetCandidateDetail = vi.mocked(getCandidateDetail)
const mockedMarkCandidateViewed = vi.mocked(markCandidateViewed)
const mockedSubmitCandidateFeedback = vi.mocked(submitCandidateFeedback)

const candidateDetail: CandidateDetail = {
  candidateId: 301,
  searchCardId: 12,
  totalScore: 82,
  rank: 1,
  feedback: null,
  isExcluded: false,
  policeItem: {
    itemName: '검정색 반지갑',
    category: 'WALLET',
    color: 'BLACK',
    foundDate: '2026-08-18',
    storagePlace: '분당경찰서',
    foundPlace: '서현역 1번 출구',
    policeManagementNo: 'F20260818-0142',
    imageUrl: null,
    originalUrl: 'https://www.lost112.go.kr/example',
  },
  scores: {
    imageScore: 88,
    textScore: 80,
    attributeScore: 84,
    timeScore: 90,
    stationProximityScore: 65,
  },
  reasons: ['물품 종류가 지갑으로 유사합니다.', '분실일과 습득일이 가깝습니다.'],
}

describe('CandidateDetailPage', () => {
  beforeEach(() => {
    vi.mocked(clearCandidateFeedback).mockReset()
    mockedGetCandidateDetail.mockReset()
    mockedMarkCandidateViewed.mockReset()
    mockedSubmitCandidateFeedback.mockReset()
  })

  it('추천 근거와 경찰 습득물 정보를 표시하고 읽음 처리한다', async () => {
    mockedGetCandidateDetail.mockResolvedValue(candidateDetail)
    mockedMarkCandidateViewed.mockResolvedValue({
      candidateId: 301,
      viewedAt: '2026-08-27T15:00:00',
    })

    renderPage()

    expect(await screen.findByRole('heading', { name: '검정색 반지갑' })).toBeInTheDocument()
    expect(screen.getByText('서현역 1번 출구')).toBeInTheDocument()
    expect(screen.getByText('F20260818-0142')).toBeInTheDocument()
    expect(screen.getByText('88점')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute(
      'href',
      '/search-cards/12/candidates',
    )
    expect(screen.getByText('물품 종류가 지갑으로 유사합니다.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /경찰민원24에서 원문 확인/ })).toHaveAttribute(
      'href',
      'https://www.lost112.go.kr/example',
    )
    await waitFor(() => expect(mockedMarkCandidateViewed).toHaveBeenCalledWith(301))
  })

  it('개별 원문이 없으면 관리번호와 경찰민원24 습득물 검색 링크를 구분한다', async () => {
    mockedGetCandidateDetail.mockResolvedValue({
      ...candidateDetail,
      policeItem: { ...candidateDetail.policeItem, originalUrl: null },
    })
    mockedMarkCandidateViewed.mockResolvedValue({
      candidateId: 301,
      viewedAt: '2026-08-27T15:00:00',
    })
    renderPage()
    expect(await screen.findByText('F20260818-0142')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '경찰민원24에서 습득물 검색' })).toHaveAttribute(
      'href',
      'https://minwon24.police.go.kr/cvlcpt/cvlcptAply.do?cvlcptId=MW-201',
    )
    expect(screen.queryByText(/원문 확인/)).not.toBeInTheDocument()
  })

  it('0~1 범위의 항목별 점수를 100점 기준으로 표시하고 누락된 값과 0점을 구분한다', async () => {
    mockedGetCandidateDetail.mockResolvedValue({
      ...candidateDetail,
      rank: null,
      isExcluded: true,
      scores: {
        imageScore: 0.886,
        textScore: 1,
        imageTextScore: 0.75,
        attributeScore: null,
        dateScore: 0.9,
        locationScore: 0,
      },
    })
    mockedMarkCandidateViewed.mockResolvedValue({
      candidateId: 301,
      viewedAt: '2026-08-27T15:00:00',
    })
    renderPage()
    expect(await screen.findByText('89점')).toBeInTheDocument()
    expect(screen.getByText('100점')).toBeInTheDocument()
    expect(screen.getByText('75점')).toBeInTheDocument()
    expect(screen.getByText('정보 없음')).toBeInTheDocument()
    expect(screen.getByText('90점')).toBeInTheDocument()
    expect(screen.getByText('0점')).toBeInTheDocument()
    expect(screen.getByLabelText('적합도 82점')).toBeInTheDocument()
    expect(screen.getByText('제외한 후보')).toBeInTheDocument()
    expect(screen.queryByText(/추천 .*위/)).not.toBeInTheDocument()
  })

  it.each(['/notifications', '/home'])(
    '%s에서 바로 연 후보는 진입한 화면으로 돌아간다',
    async (from) => {
      mockedGetCandidateDetail.mockResolvedValue(candidateDetail)
      mockedMarkCandidateViewed.mockResolvedValue({
        candidateId: 301,
        viewedAt: '2026-08-27T15:00:00',
      })
      renderPage(from)
      await screen.findByText('검정색 반지갑')
      expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute('href', from)
    },
  )

  it('후보 조회가 실패해도 열었던 목록으로 돌아간다', async () => {
    mockedGetCandidateDetail.mockRejectedValue(new Error('조회 실패'))
    renderPage('/search-cards/12/candidates')
    expect(await screen.findByRole('alert')).toHaveTextContent('후보 정보를 불러오지 못했어요.')
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute(
      'href',
      '/search-cards/12/candidates',
    )
    expect(mockedMarkCandidateViewed).not.toHaveBeenCalled()
  })

  it('후보 피드백을 저장하고 선택 상태를 갱신한다', async () => {
    const user = userEvent.setup()
    mockedGetCandidateDetail.mockResolvedValue(candidateDetail)
    mockedMarkCandidateViewed.mockResolvedValue({
      candidateId: 301,
      viewedAt: '2026-09-01T10:00:00',
    })
    mockedSubmitCandidateFeedback.mockResolvedValue({
      candidateId: 301,
      feedback: 'NOT_MINE',
      isExcluded: true,
      updatedAt: '2026-09-01T10:01:00',
    })
    const invalidate = renderPage()
    const expectedKeys = [
      ['home-summary'],
      ['candidates', 12],
      ['search-cards'],
      ['search-card', 12],
    ]
    await waitFor(() => {
      for (const queryKey of expectedKeys) expect(invalidate).toHaveBeenCalledWith({ queryKey })
    })
    invalidate.mockClear()

    const notMineButton = await screen.findByRole('button', { name: /제 물건이 아니에요/ })
    await user.click(notMineButton)

    expect(await screen.findByText('피드백을 저장했어요.')).toBeInTheDocument()
    expect(mockedSubmitCandidateFeedback).toHaveBeenCalledWith(301, 'NOT_MINE')
    for (const queryKey of expectedKeys) expect(invalidate).toHaveBeenCalledWith({ queryKey })
    expect(notMineButton).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByText('제외한 후보')).toBeInTheDocument()
    await user.click(notMineButton)
    expect(mockedSubmitCandidateFeedback).toHaveBeenCalledTimes(1)
    vi.mocked(clearCandidateFeedback).mockResolvedValue({
      candidateId: 301,
      feedback: null,
      isExcluded: false,
    })
    await user.click(screen.getByRole('button', { name: '제외 취소' }))
    expect(await screen.findByText('추천 1위')).toBeInTheDocument()
    expect(screen.queryByRole('button', { pressed: true })).not.toBeInTheDocument()
    expect(mockedMarkCandidateViewed).toHaveBeenCalledTimes(1)
  })

  it('상세를 다시 불러올 때 만료되면 이전 근거와 선택 버튼을 숨긴다', async () => {
    const user = userEvent.setup()
    mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
    mockedGetCandidateDetail
      .mockResolvedValueOnce({
        ...candidateDetail,
        feedback: 'NOT_MINE',
        isExcluded: true,
        rank: null,
      })
      .mockRejectedValueOnce(new ApiError('만료된 후보', 'COMMON4041', 404))
    vi.mocked(clearCandidateFeedback).mockResolvedValue({
      candidateId: 301,
      feedback: null,
      isExcluded: false,
    })
    renderPage()
    await user.click(await screen.findByRole('button', { name: '제외 취소' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('만료된 후보')
    expect(screen.queryByText('AI 추천 근거')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /잘 모르겠어요/ })).not.toBeInTheDocument()
  })

  it('제외한 후보에 아직 총점이 없으면 복원 후 목록에 보인다고 안내하지 않는다', async () => {
    const user = userEvent.setup()
    mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
    const unscored = { ...candidateDetail, totalScore: null, rank: null }
    mockedGetCandidateDetail
      .mockResolvedValueOnce({
        ...unscored,
        feedback: 'NOT_MINE',
        isExcluded: true,
      })
      .mockResolvedValue(unscored)
    vi.mocked(clearCandidateFeedback).mockResolvedValue({
      candidateId: 301,
      feedback: null,
      isExcluded: false,
    })
    renderPage()
    await user.click(await screen.findByRole('button', { name: '제외 취소' }))
    expect(await screen.findByText(/제외를 취소했어요./)).toBeInTheDocument()
    expect(screen.queryByText(/목록에 다시 표시/)).not.toBeInTheDocument()
    expect(screen.queryByText(/추천 .*위/)).not.toBeInTheDocument()
  })

  it('비교한 항목과 근거 충족도를 표시하고 일치, 충돌, 정보 부족을 구분한다', async () => {
    mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
    mockedGetCandidateDetail.mockResolvedValue({
      ...candidateDetail,
      evidenceCoverage: 0.5,
      scorePolicyVersion: 'ranking-text-v1',
      scores: {
        imageScore: null,
        textScore: 0.84,
        imageTextScore: null,
        attributeScore: 1,
        dateScore: 0,
        locationScore: null,
      },
      evidenceDetails: [
        { type: 'CONFLICT', element: 'DATE', message: '습득일이 분실일보다 앞서요.' },
        { type: 'MATCH', element: 'ATTRIBUTE', message: '대표 색상이 일치해요.' },
        { type: 'MISSING', element: 'IMAGE', message: '습득물 사진을 확인할 수 없어요.' },
      ],
      reasons: ['대표 색상이 일치해요.', '습득일이 분실일보다 앞서요.'],
    })
    renderPage()
    await screen.findByRole('heading', { name: 'AI 추천 근거' })
    expect(screen.getByText('비슷한 점').closest('section')).toHaveTextContent(
      '대표 색상이 일치해요.',
    )
    expect(screen.getByText('다른 점').closest('section')).toHaveTextContent(
      '습득일이 분실일보다 앞서요.',
    )
    expect(screen.getByText('확인하기 어려운 점').closest('section')).toHaveTextContent(
      '습득물 사진을 확인할 수 없어요.',
    )
    expect(screen.getAllByText('대표 색상이 일치해요.')).toHaveLength(1)
    expect(screen.getByText(/근거 충족도 50%/)).toBeInTheDocument()
    expect(screen.getByText(/6개 중 3개/)).toBeInTheDocument()
    expect(screen.getByText('0점')).toBeInTheDocument()
    expect(screen.queryByText(/확률|신뢰도/)).not.toBeInTheDocument()
  })

  it('정보 부족 근거가 없는 경우 빠진 항목만 안내하고 원인을 추정하지 않는다', async () => {
    mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
    mockedGetCandidateDetail.mockResolvedValue({
      ...candidateDetail,
      scorePolicyVersion: 'ranking-text-v1',
      evidenceCoverage: 0.5,
      scores: {
        imageScore: null,
        textScore: 0.8,
        imageTextScore: null,
        attributeScore: 1,
        dateScore: 0,
        locationScore: null,
      },
      evidenceDetails: [{ type: 'MATCH', element: 'ATTRIBUTE', message: '물품 분류가 같아요.' }],
      reasons: ['물품 분류가 같아요.'],
    })
    renderPage()
    const missing = await screen.findByRole('heading', { name: '확인하기 어려운 점' })
    expect(missing.closest('section')).toHaveTextContent('이미지 · 이미지와 설명 · 위치')
    expect(missing.closest('section')).not.toHaveTextContent(/분실·습득 시점|사진이 없/)
    const toggle = screen.getByText('항목별 비교 점수')
    expect(toggle.closest('details')).not.toHaveAttribute('open')
    await userEvent.setup().click(toggle)
    expect(toggle.closest('details')).toHaveAttribute('open')
    expect(screen.getByText('0점')).toBeVisible()
  })

  it('근거와 점수가 전부 없으면 일치를 추정하지 않는다', async () => {
    mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
    mockedGetCandidateDetail.mockResolvedValue({
      ...candidateDetail,
      totalScore: null,
      rank: null,
      evidenceDetails: [],
      reasons: [],
      evidenceCoverage: 0,
      scores: {
        imageScore: null,
        textScore: null,
        imageTextScore: null,
        attributeScore: null,
        dateScore: null,
        locationScore: null,
      },
    })
    renderPage()
    expect(await screen.findByText('아직 비교할 수 있는 항목이 없어요.')).toBeInTheDocument()
    expect(screen.getByText(/근거 충족도 0%/)).toBeInTheDocument()
    expect(screen.queryByText('비슷한 점')).not.toBeInTheDocument()
    expect(screen.queryByText('0점')).not.toBeInTheDocument()
  })

  it('제외 취소 후 실제 순위를 다시 받고 재알림 금지와 원래 필터를 유지한다', async () => {
    const user = userEvent.setup()
    mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
    mockedGetCandidateDetail
      .mockResolvedValueOnce({
        ...candidateDetail,
        isExcluded: true,
        feedback: 'NOT_MINE',
        rank: null,
      })
      .mockResolvedValue({ ...candidateDetail, rank: 3 })
    vi.mocked(clearCandidateFeedback).mockResolvedValue({
      candidateId: 301,
      feedback: null,
      isExcluded: false,
    })
    const invalidate = renderPage('/search-cards/12/candidates?includeExcluded=true')
    const undo = await screen.findByRole('button', { name: '제외 취소' })
    invalidate.mockClear()
    await user.click(undo)
    expect(await screen.findByText('추천 3위')).toBeInTheDocument()
    expect(
      await screen.findByText(/후보 목록에 다시 표시해요. 이 후보의 알림은 계속 꺼져 있어요./),
    ).toBeInTheDocument()
    expect(screen.queryByText('제외한 후보')).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute(
      'href',
      '/search-cards/12/candidates?includeExcluded=true',
    )
    expect(clearCandidateFeedback).toHaveBeenCalledWith(301)
    expect(mockedGetCandidateDetail).toHaveBeenCalledTimes(2)
    expect(mockedMarkCandidateViewed).toHaveBeenCalledTimes(1)
    for (const queryKey of [
      ['home-summary'],
      ['candidates', 12],
      ['search-card', 12],
      ['search-cards'],
    ]) {
      expect(invalidate).toHaveBeenCalledWith({ queryKey })
    }
  })

  it.each(['VERY_SIMILAR', 'UNSURE'] as const)(
    '%s 취소 실패 시 기존 선택을 유지하고 다시 취소할 수 있다',
    async (feedback) => {
      const user = userEvent.setup()
      mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
      mockedGetCandidateDetail.mockResolvedValue({ ...candidateDetail, feedback })
      vi.mocked(clearCandidateFeedback)
        .mockRejectedValueOnce(new Error('오류'))
        .mockResolvedValueOnce({
          candidateId: 301,
          feedback: null,
          isExcluded: false,
        })
      renderPage()
      const cancel = await screen.findByRole('button', { name: '피드백 취소' })
      await user.click(cancel)
      expect(await screen.findByRole('alert')).toHaveTextContent('피드백을 취소하지 못했어요.')
      expect(screen.getAllByRole('button', { pressed: true })).toHaveLength(1)
      await user.click(cancel)
      expect(await screen.findByText('피드백을 취소했어요.')).toBeInTheDocument()
      expect(screen.queryByRole('button', { pressed: true })).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '피드백 취소' })).not.toBeInTheDocument()
      expect(mockedSubmitCandidateFeedback).not.toHaveBeenCalled()
    },
  )

  it('피드백 저장 실패 후 다시 선택해 재시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetCandidateDetail.mockResolvedValue(candidateDetail)
    mockedMarkCandidateViewed.mockResolvedValue({
      candidateId: 301,
      viewedAt: '2026-09-01T10:00:00',
    })
    mockedSubmitCandidateFeedback
      .mockRejectedValueOnce(new Error('저장 실패'))
      .mockResolvedValueOnce({
        candidateId: 301,
        feedback: 'UNSURE',
        isExcluded: false,
        updatedAt: '2026-09-01T10:01:00',
      })
    renderPage()

    const unsureButton = await screen.findByRole('button', { name: /잘 모르겠어요/ })
    await user.click(unsureButton)
    expect(await screen.findByRole('alert')).toHaveTextContent('피드백을 저장하지 못했어요.')

    await user.click(unsureButton)
    expect(await screen.findByText('피드백을 저장했어요.')).toBeInTheDocument()
    expect(mockedSubmitCandidateFeedback).toHaveBeenCalledTimes(2)
  })
})

function renderPage(from?: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[{ pathname: '/candidates/301', state: { from } }]}>
        <Routes>
          <Route path="/candidates/:candidateId" element={<CandidateDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return invalidate
}
