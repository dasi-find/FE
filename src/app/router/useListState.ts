import { useQueryClient } from '@tanstack/react-query'
import { useLayoutEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'

type ListState<T> = { filter: T; page: number }

// Use the history entry, so opening a fresh tab doesn't inherit a previous filter.
export function useListState<T extends string>(initialFilter: T) {
  const { key, pathname } = useLocation()
  const client = useQueryClient()
  const saved = client.getQueryData<ListState<T>>(['list-state', pathname, key])
  const [filter, setFilter] = useState<T>(saved?.filter ?? initialFilter)
  const [page, setPage] = useState(saved?.page ?? 0)

  useLayoutEffect(() => {
    client.setQueryData(['list-state', pathname, key], { filter, page })
  }, [client, filter, key, page, pathname])

  return { filter, page, setFilter, setPage }
}
