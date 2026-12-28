import { skipToken, useQuery, type QueryClient } from '@tanstack/react-query'

import { ApiError } from '../../../api/apiError'
import { getSearchCard, type SearchCardDetail } from '../../searchCard/api/searchCardApi'

const checkKey = (id: number) => ['candidate-check', id] as const
const delays = [1000, 2000, 4000, 8000, 12000, 15000, 15000, 15000]

export function useCheckingCandidates(id: number) {
  const { data } = useQuery({ queryKey: checkKey(id), queryFn: skipToken })
  return Boolean(data)
}

export function stopCandidateCheck(client: QueryClient, id: number) {
  if (!client.getQueryData(checkKey(id))) return
  client.setQueryData(checkKey(id), null)
  // A check started before an edit or close must not overwrite the newer card.
  void client.cancelQueries({ queryKey: ['search-card', id], exact: true })
}

// Keep the short check alive across navigation. Clearing the session or editing the
// same card invalidates the token, so an old timer cannot start another request.
export function startCandidateCheck(client: QueryClient, id: number) {
  stopCandidateCheck(client, id)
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
        if (card.status !== 'ACTIVE' || (card.candidateCount ?? 0) > 0) {
          // An uncached first request is otherwise reused by invalidateQueries.
          // Discard any pre-match responses, including on screens entered while waiting.
          const summaries = [
            ['candidates', id],
            ['search-cards'],
            ['home-summary'],
            ['notifications'],
          ]
          await Promise.all(summaries.map((queryKey) => client.cancelQueries({ queryKey })))
          if (!current()) return
          for (const queryKey of summaries) void client.invalidateQueries({ queryKey })
          stopCandidateCheck(client, id)
          return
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
