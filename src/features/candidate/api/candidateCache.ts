import type { QueryClient } from '@tanstack/react-query'

export function removeSearchCardCandidates(client: QueryClient, searchCardId: number) {
  client.removeQueries({ queryKey: ['candidates', searchCardId] })
  // Detail keys contain the candidate ID, so match the card in the cached response.
  client.removeQueries({
    queryKey: ['candidate'],
    predicate: ({ state: { data } }) =>
      data !== null &&
      typeof data === 'object' &&
      'searchCardId' in data &&
      data.searchCardId === searchCardId,
  })
}
