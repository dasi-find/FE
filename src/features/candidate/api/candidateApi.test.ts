import { beforeEach, describe, expect, it, vi } from 'vitest'

import { httpClient } from '../../../api/httpClient'
import {
  clearCandidateFeedback,
  getCandidateContext,
  getCandidateDetail,
  getCandidates,
  markCandidateViewed,
  submitCandidateFeedback,
} from './candidateApi'

vi.mock('../../../api/httpClient', () => ({
  httpClient: { get: vi.fn(), delete: vi.fn(), put: vi.fn(), post: vi.fn() },
}))

const mockedGet = vi.mocked(httpClient.get)
const mockedPut = vi.mocked(httpClient.put)
const mockedPost = vi.mocked(httpClient.post)

describe('candidateApi', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    vi.mocked(httpClient.delete).mockReset()
    mockedPut.mockReset()
    mockedPost.mockReset()
  })

  it('최소 점수 제한 없이 요청한 후보 5개씩만 서버 추천순으로 반환한다', async () => {
    const firstPage = {
      content: [
        candidate(301, 82),
        candidate(302, 61),
        candidate(303, 60),
        candidate(304, 59),
        candidate(305, 51),
      ],
      page: 0,
      size: 5,
      totalElements: 6,
      hasNext: true,
    }
    const nextPage = { ...firstPage, page: 1, hasNext: false, content: [candidate(306, 47)] }
    mockedGet
      .mockResolvedValueOnce({ data: { result: firstPage } })
      .mockResolvedValueOnce({ data: { result: nextPage } })

    await expect(getCandidates(12)).resolves.toEqual(firstPage)
    expect(mockedGet).toHaveBeenCalledTimes(1)
    expect(mockedGet).toHaveBeenCalledWith('/v1/search-cards/12/candidates', {
      params: { includeExcluded: false, page: 0, size: 5 },
    })
    await expect(getCandidates(12, 1)).resolves.toEqual(nextPage)
    expect(mockedGet).toHaveBeenLastCalledWith('/v1/search-cards/12/candidates', {
      params: { includeExcluded: false, page: 1, size: 5 },
    })
  })

  it('제외한 후보를 포함해도 서버 순서대로 요청한 페이지만 조회한다', async () => {
    const content = [{ ...candidate(302, 76), rank: null, feedback: 'NOT_MINE' }]
    const result = { content, page: 1, size: 5, totalElements: 6, hasNext: false }
    mockedGet.mockResolvedValueOnce({ data: { result } })

    await expect(getCandidates(12, 1, true)).resolves.toEqual(result)
    expect(mockedGet).toHaveBeenCalledWith('/v1/search-cards/12/candidates', {
      params: { includeExcluded: true, page: 1, size: 5 },
    })
  })

  it('후보 피드백을 본문 없이 삭제하고 빈 선택과 복원 여부를 반환한다', async () => {
    const result = { candidateId: 301, feedback: null, isExcluded: false }
    vi.mocked(httpClient.delete).mockResolvedValueOnce({ data: { result } })
    await expect(clearCandidateFeedback(301)).resolves.toEqual(result)
    expect(httpClient.delete).toHaveBeenCalledWith('/v1/candidates/301/feedback')
    expect(mockedPut).not.toHaveBeenCalled()
  })

  it('이전 링크의 카드 ID와 상태만 조회하고 열람 처리는 하지 않는다', async () => {
    const result = { searchCardId: 12, status: 'CUSTODY_ENDED' }
    mockedGet.mockResolvedValueOnce({ data: { result } })
    await expect(getCandidateContext(301)).resolves.toEqual(result)
    expect(mockedGet).toHaveBeenCalledWith('/v1/candidates/301/context')
    expect(mockedPost).not.toHaveBeenCalled()
  })

  it('후보 상세를 조회하고 읽음 처리한다', async () => {
    const detail = { candidateId: 301, searchCardId: 12 }
    const viewed = { candidateId: 301, viewedAt: '2026-08-27T15:00:00' }
    mockedGet.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result: detail },
    })
    mockedPost.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result: viewed },
    })

    await expect(getCandidateDetail(301)).resolves.toEqual(detail)
    await expect(markCandidateViewed(301)).resolves.toEqual(viewed)
    expect(mockedGet).toHaveBeenCalledWith('/v1/candidates/301')
    expect(mockedPost).toHaveBeenCalledWith('/v1/candidates/301/view', {})
  })

  it('후보 피드백을 저장한다', async () => {
    const result = {
      candidateId: 301,
      feedback: 'NOT_MINE' as const,
      isExcluded: true,
    }
    mockedPut.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result },
    })

    await expect(submitCandidateFeedback(301, 'NOT_MINE')).resolves.toEqual(result)

    expect(mockedPut).toHaveBeenCalledWith('/v1/candidates/301/feedback', {
      feedback: 'NOT_MINE',
    })
  })
})

function candidate(candidateId: number, totalScore: number) {
  return {
    candidateId,
    rank: candidateId - 300,
    itemName: '반지갑',
    color: 'BLACK',
    foundDate: '2026-08-18',
    storagePlace: '분당경찰서',
    imageUrl: null,
    totalScore,
    isNew: true,
    feedback: null,
    reasons: ['종류가 유사합니다.'],
  }
}
