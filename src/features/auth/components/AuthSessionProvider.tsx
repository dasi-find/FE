import { useEffect, type PropsWithChildren } from 'react'

import { restoreAuthSession } from '../model/restoreAuthSession'
import { listenForWithdrawal } from '../model/withdrawalChannel'

export function AuthSessionProvider({ children }: PropsWithChildren) {
  useEffect(() => {
    void restoreAuthSession()
    return listenForWithdrawal()
  }, [])

  return children
}
