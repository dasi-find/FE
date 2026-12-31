import {
  skipToken,
  useQuery,
  useQueryClient,
  type QueryClient,
  type QueryFilters,
} from '@tanstack/react-query'
import { useEffect } from 'react'

import { ApiError } from '../../../api/apiError'
import {
  getSearchCard,
  type MatchingStatus,
  type SearchCardDetail,
} from '../../searchCard/api/searchCardApi'
import { needsMatchingCheck } from '../model/matchingStatus'
import { candidateDetailsForCard } from './candidateCache'

const checkKey = (id: number) => ['candidate-check', id] as const
const delays = [1000, 2000, 4000, 8000, 12000, 15000, 15000, 15000]

export function useCheckingCandidates(id: number, status?: MatchingStatus) {
  const client = useQueryClient()
  const { data } = useQuery({ queryKey: checkKey(id), queryFn: skipToken })
  const pending = needsMatchingCheck(status)
  // Re-entering a pending card resumes one bounded check. The timer ending or
  // QUEUED changing to RUNNING must not restart it indefinitely.
  useEffect(() => {
    if (pending && !client.getQueryData(checkKey(id))) startCandidateCheck(client, id)
  }, [client, id, pending])
  return Boolean(data)
}

// A list can contain many cards. Refresh its one summary request, never each card.
export function useMatchingSummaryRefresh(pending: boolean, refetch: () => Promise<unknown>) {
  useEffect(() => {
    if (!pending) return
    let remaining = 5
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refetch()
      if (--remaining === 0) window.clearInterval(timer)
    }, 15_000)
    return () => window.clearInterval(timer)
  }, [pending, refetch])
}

export function stopCandidateCheck(client: QueryClient, id: number) {
  if (!client.getQueryData(checkKey(id))) return
  client.setQueryData(checkKey(id), null)
  // A check started before an edit or close must not overwrite the newer card.
  void client.cancelQueries({ queryKey: ['search-card', id], exact: true })
}

// Keep the short check alive across navigation. Clearing the session or editing the
// same card invalidates the token, so an old timer cannot start another request.
export function startCandidateCheck(client: QueryClient, id: number, status?: MatchingStatus) {
  stopCandidateCheck(client, id)
  if (status && !needsMatchingCheck(status)) return
  const key = checkKey(id)
  const token = Symbol()
  client.setQueryData(key, token)
  const expiresAt = Date.now() + 85_000
  const detailKey = ['search-card', id]
  const current = () => client.getQueryData(key) === token

  function schedule(attempt: number) {
    if (!current()) return
    const delay = delays[attempt]
    if (!delay || Date.now() + delay > expiresAt) {
      stopCandidateCheck(client, id)
      return
    }
    setTimeout(async () => {
      if (!current()) return
      const cached = client.getQueryData<SearchCardDetail>(detailKey)
      if (Date.now() >= expiresAt || (cached && cached.status !== 'ACTIVE')) {
        stopCandidateCheck(client, id)
        return
      }
      try {
        const card = await client.fetchQuery({
          queryKey: detailKey,
          queryFn: () => getSearchCard(id),
          staleTime: 0,
          retry: false,
          networkMode: 'always',
        })
        if (!current()) return
        const finished =
          card.status !== 'ACTIVE' ||
          (card.matchingStatus
            ? !needsMatchingCheck(card.matchingStatus)
            : (card.candidateCount ?? 0) > 0)
        const changed = card.matchingStatus && card.matchingStatus !== cached?.matchingStatus
        if (finished || changed) {
          // An uncached first request is otherwise reused by invalidateQueries.
          // Discard any pre-match responses, including on screens entered while waiting.
          const targets: QueryFilters[] = [
            { queryKey: ['candidates', id] },
            { queryKey: ['search-cards'] },
            { queryKey: ['home-summary'] },
          ]
          if (finished) targets.push({ queryKey: ['notifications'] }, candidateDetailsForCard(id))
          await Promise.all(targets.map((target) => client.cancelQueries(target)))
          if (!current()) return
          for (const target of targets) void client.invalidateQueries(target)
          if (finished) {
            stopCandidateCheck(client, id)
            return
          }
        }
      } catch (error) {
        if (!current()) return
        if (error instanceof ApiError && [401, 403, 404, 429].includes(error.status ?? 0)) {
          stopCandidateCheck(client, id)
          return
        }
      }
      schedule(attempt + 1)
    }, delay)
  }

  schedule(0)
}
