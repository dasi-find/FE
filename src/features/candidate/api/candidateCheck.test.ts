import { QueryClient, QueryObserver } from '@tanstack/react-query'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../../../api/apiError'
import { getSearchCard, type SearchCardDetail } from '../../searchCard/api/searchCardApi'
import { startCandidateCheck, stopCandidateCheck } from './candidateCheck'

vi.mock('../../searchCard/api/searchCardApi', () => ({ getSearchCard: vi.fn() }))

const getCard = vi.mocked(getSearchCard)
const active = { id: 12, status: 'ACTIVE', candidateCount: 0 } as SearchCardDetail
const client = new QueryClient({ defaultOptions: { queries: { staleTime: 30_000 } } })

describe('등록 직후 후보 확인', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    getCard.mockReset().mockResolvedValue(active)
  })

  afterEach(() => {
    client.clear()
    vi.useRealTimers()
  })

  it('후보가 없으면 간격을 늘려 확인하고 정해진 횟수에서 멈춘다', async () => {
    startCandidateCheck(client, 12)
    await vi.advanceTimersByTimeAsync(2999)
    expect(getCard).toHaveBeenCalledOnce()
    await vi.advanceTimersByTimeAsync(1)
    expect(getCard).toHaveBeenCalledTimes(2)
    await vi.advanceTimersByTimeAsync(90_000)
    expect(getCard).toHaveBeenCalledTimes(8)
    expect(client.getQueryData(['candidate-check', 12])).toBeNull()
  })

  it('일시적인 실패 후에는 다시 확인하고 후보가 생기면 바로 멈춘다', async () => {
    getCard.mockRejectedValueOnce(new Error('연결 지연')).mockResolvedValueOnce({
      ...active,
      candidateCount: 1,
    })
    startCandidateCheck(client, 12)
    await vi.advanceTimersByTimeAsync(90_000)
    expect(getCard).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(['search-card', 12])).toMatchObject({ candidateCount: 1 })
  })

  it('이전 후보가 있어도 비교 중에는 기다리고 후보 없음이 확정되면 즉시 갱신한다', async () => {
    const key = ['candidates', 12, { includeExcluded: true }]
    client.setQueryData(key, [])
    getCard
      .mockResolvedValueOnce({ ...active, matchingStatus: 'RUNNING', candidateCount: 1 })
      .mockResolvedValueOnce({ ...active, matchingStatus: 'NO_CANDIDATES' })
    startCandidateCheck(client, 12, 'QUEUED')
    await vi.advanceTimersByTimeAsync(90_000)
    expect(getCard).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(['candidate-check', 12])).toBeNull()
    expect(client.getQueryState(key)?.isInvalidated).toBe(true)
  })

  it('실패 후 자동 재시도가 끝나면 성공한 비교 결과를 반영한다', async () => {
    getCard
      .mockResolvedValueOnce({ ...active, matchingStatus: 'FAILED' })
      .mockResolvedValueOnce({ ...active, matchingStatus: 'COMPLETED', candidateCount: 1 })
    startCandidateCheck(client, 12, 'QUEUED')
    await vi.advanceTimersByTimeAsync(90_000)
    expect(getCard).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(['search-card', 12])).toMatchObject({ matchingStatus: 'COMPLETED' })
  })

  it('계속 대기 중이어도 확인은 제한하고 완료나 종료 상태로는 시작하지 않는다', async () => {
    for (const status of ['COMPLETED', 'NO_CANDIDATES', 'INACTIVE', 'UNKNOWN'] as const) {
      startCandidateCheck(client, 12, status)
      expect(client.getQueryData(['candidate-check', 12])).toBeUndefined()
    }
    getCard.mockResolvedValue({ ...active, matchingStatus: 'QUEUED' })
    startCandidateCheck(client, 12, 'QUEUED')
    await vi.advanceTimersByTimeAsync(180_000)
    expect(getCard).toHaveBeenCalledTimes(8)
    expect(client.getQueryData(['candidate-check', 12])).toBeNull()
  })

  it('후보가 생기면 열린 알림 목록의 이전 요청을 대체하고 미확인 개수도 갱신한다', async () => {
    const list = ['notifications', 'ALL', 0]
    const unread = ['notifications', 'unread-count']
    const filtered = ['notifications', 'UNREAD', 0]
    let previous!: (ids: number[]) => void
    const getList = vi
      .fn<() => Promise<number[]>>()
      .mockReturnValueOnce(new Promise((resolve) => (previous = resolve)))
      .mockResolvedValue([301])
    client.setQueryData(unread, { unreadCount: 0 })
    client.setQueryData(filtered, [])
    const closeList = new QueryObserver(client, { queryKey: list, queryFn: getList }).subscribe(
      () => {},
    )
    const closeCount = new QueryObserver(client, {
      queryKey: unread,
      queryFn: async () => ({ unreadCount: 1 }),
    }).subscribe(() => {})
    try {
      getCard.mockResolvedValueOnce({ ...active, candidateCount: 1 })
      startCandidateCheck(client, 12)
      await vi.advanceTimersByTimeAsync(1000)
      previous([])
      await vi.advanceTimersByTimeAsync(0)
      expect(client.getQueryData(list)).toEqual([301])
      expect(client.getQueryData(unread)).toEqual({ unreadCount: 1 })
      expect(client.getQueryState(filtered)?.isInvalidated).toBe(true)
    } finally {
      closeList()
      closeCount()
    }
  })

  it('재비교가 끝나면 해당 카드의 상세만 갱신하고 늦은 응답을 무시한다', async () => {
    const open = ['candidate', 301]
    const unopened = ['candidate', 302]
    const other = ['candidate', 303]
    const old = { searchCardId: 12, totalScore: 63, rank: 3, reasons: ['색상'] }
    const latest = { ...old, totalScore: 89, rank: 1, reasons: ['색상', '사진'] }
    client.setQueryData(open, old)
    client.setQueryData(unopened, old)
    client.setQueryData(other, { ...old, searchCardId: 13 })
    let previous!: (data: typeof old) => void
    const getDetail = vi
      .fn<() => Promise<typeof old>>()
      .mockReturnValueOnce(new Promise((resolve) => (previous = resolve)))
      .mockResolvedValue(latest)
    const unsubscribe = new QueryObserver(client, {
      queryKey: open,
      queryFn: getDetail,
      staleTime: 0,
    }).subscribe(() => {})
    try {
      getCard.mockResolvedValueOnce({ ...active, matchingStatus: 'COMPLETED', candidateCount: 2 })
      startCandidateCheck(client, 12, 'RUNNING')
      await vi.advanceTimersByTimeAsync(1000)
      previous(old)
      await vi.advanceTimersByTimeAsync(0)
      expect(client.getQueryData(open)).toEqual(latest)
      expect(client.getQueryState(unopened)?.isInvalidated).toBe(true)
      expect(client.getQueryState(other)?.isInvalidated).toBe(false)
    } finally {
      unsubscribe()
    }
  })

  it('로그아웃 전 요청이 늦게 도착해도 새 세션의 알림을 갱신하지 않는다', async () => {
    let respond!: (card: SearchCardDetail) => void
    getCard.mockReturnValueOnce(new Promise((resolve) => (respond = resolve)))
    startCandidateCheck(client, 12)
    await vi.advanceTimersByTimeAsync(1000)
    client.clear()
    const unread = ['notifications', 'unread-count']
    client.setQueryData(unread, { unreadCount: 0 })
    respond({ ...active, candidateCount: 1 })
    await vi.advanceTimersByTimeAsync(90_000)
    expect(client.getQueryState(unread)?.isInvalidated).toBe(false)
    expect(getCard).toHaveBeenCalledOnce()
  })

  it('권한이 없거나 삭제된 카드의 응답을 받으면 다시 요청하지 않는다', async () => {
    getCard.mockRejectedValue(new ApiError('조회 불가', 'COMMON4041', 404))
    startCandidateCheck(client, 12)
    await vi.advanceTimersByTimeAsync(90_000)
    expect(getCard).toHaveBeenCalledOnce()
  })

  it('종료 카드와 세션이 변경된 카드를 조회하지 않는다', async () => {
    client.setQueryData(['search-card', 12], { ...active, status: 'CLOSED' })
    startCandidateCheck(client, 12)
    await vi.advanceTimersByTimeAsync(3000)
    startCandidateCheck(client, 13)
    client.clear()
    await vi.advanceTimersByTimeAsync(90_000)
    expect(getCard).not.toHaveBeenCalled()
  })

  it('종료 전에 보낸 요청이 나중에 도착해도 종료 상태를 덮어쓰지 않는다', async () => {
    let respond!: (card: SearchCardDetail) => void
    getCard.mockReturnValueOnce(new Promise((resolve) => (respond = resolve)))
    startCandidateCheck(client, 12)
    await vi.advanceTimersByTimeAsync(1000)
    stopCandidateCheck(client, 12)
    client.setQueryData(['search-card', 12], { ...active, status: 'CLOSED' })
    respond({ ...active, candidateCount: 1 })
    await vi.advanceTimersByTimeAsync(90_000)
    expect(getCard).toHaveBeenCalledOnce()
    expect(client.getQueryData(['search-card', 12])).toMatchObject({ status: 'CLOSED' })
  })

  it('수정 전 응답이 늦게 도착해도 새 확인 작업을 중단하거나 결과를 덮어쓰지 않는다', async () => {
    let respond!: (card: SearchCardDetail) => void
    getCard
      .mockReturnValueOnce(new Promise((resolve) => (respond = resolve)))
      .mockResolvedValueOnce({ ...active, candidateCount: 2 })
    startCandidateCheck(client, 12)
    await vi.advanceTimersByTimeAsync(1000)
    startCandidateCheck(client, 12)
    respond({ ...active, candidateCount: 1 })
    await vi.advanceTimersByTimeAsync(90_000)
    expect(getCard).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(['search-card', 12])).toMatchObject({ candidateCount: 2 })
  })
})
