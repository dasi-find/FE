import type { InfiniteData, QueryClient, QueryFilters } from '@tanstack/react-query'

import type { CandidateDetail, CandidateFeedbackResult, CandidatePage } from './candidateApi'

function belongsToCard(data: unknown, searchCardId: number) {
  return (
    data !== null &&
    typeof data === 'object' &&
    'searchCardId' in data &&
    data.searchCardId === searchCardId
  )
}

export function candidateDetailsForCard(searchCardId: number): QueryFilters {
  // Detail keys contain the candidate ID, so match the card in the cached response.
  return {
    queryKey: ['candidate'],
    predicate: ({ state }) => belongsToCard(state.data, searchCardId),
  }
}

export function removeSearchCardCandidates(client: QueryClient, searchCardId: number) {
  client.removeQueries({ queryKey: ['candidates', searchCardId] })
  client.removeQueries(candidateDetailsForCard(searchCardId))
}

// On a dead link the next screen must fetch a fresh list, including the excluded view.
export function clearUnavailableCandidate(
  client: QueryClient,
  cardId?: number,
  candidateId?: number,
) {
  for (const key of ['notifications', 'home-summary', 'search-cards']) {
    client.removeQueries({ queryKey: [key], type: 'inactive' })
  }
  // An old email may be the only remaining reference after a physical deletion.
  if (!cardId && candidateId) {
    const lists = client.getQueriesData<InfiniteData<CandidatePage>>({ queryKey: ['candidates'] })
    const match = lists.find(([, data]) =>
      data?.pages?.some((page) => page.content.some((item) => item.candidateId === candidateId)),
    )
    if (typeof match?.[0][1] === 'number') cardId = match[0][1]
  }
  if (!cardId) return
  client.removeQueries({ queryKey: ['candidates', cardId], type: 'inactive' })
  client.removeQueries({ ...candidateDetailsForCard(cardId), type: 'inactive' })
  client.removeQueries({ queryKey: ['search-card', cardId], type: 'inactive' })
}

export async function deactivateCandidateLists(client: QueryClient, searchCardId: number) {
  const lists = { queryKey: ['candidates', searchCardId] }
  await client.cancelQueries(lists)
  // Inactive lists retain their data until opened. Prevent a stale page from
  // restarting checks before the first post-close response arrives.
  client.setQueriesData<InfiniteData<CandidatePage>>(
    lists,
    (current) =>
      current && {
        ...current,
        pages: current.pages.map((page) => ({ ...page, matchingStatus: 'INACTIVE' })),
      },
  )
  await client.invalidateQueries(lists)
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
