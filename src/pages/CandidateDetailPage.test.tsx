import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/apiError'
import {
  clearCandidateFeedback,
  getCandidateContext,
  getCandidateDetail,
  markCandidateViewed,
  submitCandidateFeedback,
  type CandidateDetail,
} from '../features/candidate/api/candidateApi'
import { CandidateDetailPage } from './CandidateDetailPage'

vi.mock('../features/candidate/api/candidateApi', () => ({
  clearCandidateFeedback: vi.fn(),
  getCandidateContext: vi.fn(),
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
    vi.mocked(getCandidateContext).mockReset()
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

  it.each([
    ['CUSTODY_ENDED', '보관이 종료된 습득물이에요.'],
    ['OUTDATED', '후보 정보가 변경됐어요.'],
  ] as const)('이전 알림에서 %s 상태라면 최신 후보만 안내한다', async (status, title) => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })
    client.setQueryData(['candidate', 301], candidateDetail)
    client.setQueryData(['candidates', 12], { pages: [] })
    client.setQueryData(['candidates', 12, { includeExcluded: true }], { pages: [] })
    client.setQueryData(['candidates', 77], { pages: [] })
    client.setQueryData(['notifications', 'ALL', 0], { content: [] })
    mockedGetCandidateDetail.mockRejectedValue(new ApiError('이전 후보', 'COMMON4041', 404))
    vi.mocked(getCandidateContext).mockResolvedValue({ searchCardId: 12, status })
    renderPage('/notifications', client)
    expect(screen.queryByText('검정색 반지갑')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '최신 후보 보기' })).toHaveAttribute(
      'href',
      '/search-cards/12/candidates',
    )
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute(
      'href',
      '/notifications',
    )
    expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
    expect(mockedMarkCandidateViewed).not.toHaveBeenCalled()
    expect(getCandidateContext).toHaveBeenCalledWith(301)
    expect(mockedGetCandidateDetail).toHaveBeenCalledTimes(1)
    expect(client.getQueriesData({ queryKey: ['candidates', 12] })).toHaveLength(0)
    expect(client.getQueryData(['notifications', 'ALL', 0])).toBeUndefined()
    expect(client.getQueryData(['candidates', 77])).toBeDefined()
  })

  it.each([403, 404, 410])(
    '카드를 확인할 수 없으면 캐시의 ID로 이동하지 않는다 (%i)',
    async (status) => {
      const client = new QueryClient()
      client.setQueryData(['candidate', 301], candidateDetail)
      mockedGetCandidateDetail.mockRejectedValue(new ApiError('비공개', 'COMMON4041', status))
      vi.mocked(getCandidateContext).mockRejectedValue(
        new ApiError('사라진 후보', 'COMMON4041', 404),
      )
      renderPage(undefined, client)
      expect(await screen.findByRole('link', { name: '내 수색카드 보기' })).toHaveAttribute(
        'href',
        '/search-cards',
      )
      expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute(
        'href',
        '/search-cards',
      )
      expect(screen.queryByText('검정색 반지갑')).not.toBeInTheDocument()
      expect(screen.queryByText('비공개')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: '다시 시도' })).not.toBeInTheDocument()
      expect(getCandidateContext).toHaveBeenCalledTimes(status === 403 ? 0 : 1)
      expect(mockedMarkCandidateViewed).not.toHaveBeenCalled()
    },
  )

  it.each(['bad', '1e2', '0x12', '0', '9007199254740992'])(
    '잘못된 링크 %s는 조회하지 않는다',
    async (id) => {
      renderPage(undefined, undefined, '/candidates/' + id)
      expect(screen.getByRole('link', { name: '내 수색카드 보기' })).toHaveAttribute(
        'href',
        '/search-cards',
      )
      expect(mockedGetCandidateDetail).not.toHaveBeenCalled()
      expect(getCandidateContext).not.toHaveBeenCalled()
    },
  )

  it('상태 조회가 일시 실패하면 재시도하고 다시 유효해진 후보는 상세를 다시 연다', async () => {
    const user = userEvent.setup()
    mockedGetCandidateDetail
      .mockRejectedValueOnce(new ApiError('변경', 'COMMON4041', 404))
      .mockResolvedValueOnce(candidateDetail)
    vi.mocked(getCandidateContext)
      .mockRejectedValueOnce(new ApiError('일시 오류', 'COMMON5001', 500))
      .mockResolvedValueOnce({ searchCardId: 12, status: 'AVAILABLE' })
    mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
    renderPage()
    await user.click(await screen.findByRole('button', { name: '다시 시도' }))
    await user.click(await screen.findByRole('button', { name: '후보 다시 보기' }))
    expect(await screen.findByText('검정색 반지갑')).toBeInTheDocument()
    expect(mockedMarkCandidateViewed).toHaveBeenCalledTimes(1)
  })

  it.each(['view', 'feedback'])(
    '%s 도중 보관이 끝나면 이전 정보와 피드백을 숨긴다',
    async (action) => {
      const user = userEvent.setup()
      const missing = new ApiError('이전 후보', 'COMMON4041', 404)
      mockedGetCandidateDetail.mockResolvedValue(candidateDetail)
      vi.mocked(getCandidateContext).mockResolvedValue({
        searchCardId: 12,
        status: 'CUSTODY_ENDED',
      })
      if (action === 'view') mockedMarkCandidateViewed.mockRejectedValue(missing)
      else {
        mockedMarkCandidateViewed.mockResolvedValue({ candidateId: 301, viewedAt: '2026-12-28' })
        mockedSubmitCandidateFeedback.mockRejectedValue(missing)
      }
      renderPage()
      if (action === 'feedback')
        await user.click(await screen.findByRole('button', { name: /잘 모르겠어요/ }))
      expect(await screen.findByText('보관이 종료된 습득물이에요.')).toBeInTheDocument()
      expect(screen.queryByText('검정색 반지갑')).not.toBeInTheDocument()
      expect(screen.queryByText('F20260818-0142')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: /잘 모르겠어요/ })).not.toBeInTheDocument()
    },
  )

  it('목록에서 처음 연 후보가 삭제되면 해당 카드의 캐시를 비우고 내 수색으로 안내한다', async () => {
    const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })
    client.setQueryData(['candidates', 12], { pages: [{ content: [{ candidateId: 301 }] }] })
    client.setQueryData(['candidates', 12, { includeExcluded: true }], { pages: [] })
    client.setQueryData(['search-card', 12], { id: 12 })
    const missing = new ApiError('삭제됨', 'COMMON4041', 404)
    mockedGetCandidateDetail.mockRejectedValue(missing)
    vi.mocked(getCandidateContext).mockRejectedValue(missing)
    renderPage('/search-cards/12/candidates', client)
    await screen.findByRole('link', { name: '내 수색카드 보기' })
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute('href', '/search-cards')
    expect(client.getQueriesData({ queryKey: ['candidates', 12] })).toHaveLength(0)
    expect(client.getQueryData(['search-card', 12])).toBeUndefined()
  })

  it('상태 확인 직후 삭제된 후보를 다시 열면 재조회 안내를 반복하지 않는다', async () => {
    const missing = new ApiError('삭제됨', 'COMMON4041', 404)
    mockedGetCandidateDetail.mockResolvedValueOnce(candidateDetail).mockRejectedValueOnce(missing)
    mockedMarkCandidateViewed.mockRejectedValue(missing)
    vi.mocked(getCandidateContext)
      .mockResolvedValueOnce({ searchCardId: 12, status: 'AVAILABLE' })
      .mockRejectedValueOnce(missing)
    renderPage()
    await userEvent.setup().click(await screen.findByRole('button', { name: '후보 다시 보기' }))
    expect(await screen.findByRole('link', { name: '내 수색카드 보기' })).toHaveAttribute(
      'href',
      '/search-cards',
    )
    expect(getCandidateContext).toHaveBeenCalledTimes(2)
    expect(screen.queryByText('검정색 반지갑')).not.toBeInTheDocument()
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
    vi.mocked(getCandidateContext).mockResolvedValue({ searchCardId: 12, status: 'OUTDATED' })
    renderPage()
    await user.click(await screen.findByRole('button', { name: '제외 취소' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('후보 정보가 변경됐어요.')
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

function renderPage(from?: string, client?: QueryClient, pathname = '/candidates/301') {
  const queryClient =
    client ??
    new QueryClient({
      defaultOptions: { queries: { retry: false, gcTime: 0 } },
    })
  const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[{ pathname, state: { from } }]}>
        <Routes>
          <Route path="/candidates/:candidateId" element={<CandidateDetailPage />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return invalidate
}
