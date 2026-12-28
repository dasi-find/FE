import type { QueryClient } from '@tanstack/react-query'

import type { CandidateDetail, CandidateFeedbackResult } from './candidateApi'

function belongsToCard(data: unknown, searchCardId: number) {
  return (
    data !== null &&
    typeof data === 'object' &&
    'searchCardId' in data &&
    data.searchCardId === searchCardId
  )
}

export function removeSearchCardCandidates(client: QueryClient, searchCardId: number) {
  client.removeQueries({ queryKey: ['candidates', searchCardId] })
  // Detail keys contain the candidate ID, so match the card in the cached response.
  client.removeQueries({
    queryKey: ['candidate'],
    predicate: ({ state }) => belongsToCard(state.data, searchCardId),
  })
}

export function updateFeedbackCache(
  client: QueryClient,
  searchCardId: number,
  result: CandidateFeedbackResult,
  wasExcluded: boolean,
) {
  const { candidateId, feedback, isExcluded } = result
  client.setQueryData<CandidateDetail>(['candidate', candidateId], (current) =>
    current
      ? { ...current, feedback, isExcluded, rank: isExcluded || wasExcluded ? null : current.rank }
      : current,
  )

  if (wasExcluded === isExcluded) return
  // The write response has no rank. Refetch on restoration, and expire the other cached ranks.
  return client.invalidateQueries({
    queryKey: ['candidate'],
    predicate: ({ queryKey, state }) =>
      (!isExcluded || queryKey[1] !== candidateId) && belongsToCard(state.data, searchCardId),
  })
}
