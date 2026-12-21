import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { useEffect, useState, type PropsWithChildren } from 'react'

import { AuthSessionProvider } from '../../features/auth/components/AuthSessionProvider'
import { getCurrentUser, subscribeAuthSession } from '../../features/auth/model/authSessionStore'

export function AppProviders({ children }: PropsWithChildren) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            retry: 1,
            staleTime: 30_000,
          },
        },
      }),
  )

  useEffect(() => {
    let userId = getCurrentUser()?.id
    return subscribeAuthSession(() => {
      const nextUserId = getCurrentUser()?.id
      if (userId === nextUserId) return

      userId = nextUserId
      queryClient.clear()
    })
  }, [queryClient])

  return (
    <QueryClientProvider client={queryClient}>
      <AuthSessionProvider>{children}</AuthSessionProvider>
    </QueryClientProvider>
  )
}
