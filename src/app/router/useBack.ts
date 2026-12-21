import { useNavigate, useOutletContext } from 'react-router-dom'

export type BackNavigation = (destination: string) => boolean

export function useBack() {
  const pop = useOutletContext<BackNavigation | null>()
  const navigate = useNavigate()
  return (destination: string, state?: unknown) => {
    if (!pop?.(destination)) {
      navigate(destination, { replace: true, viewTransition: true, state })
    }
  }
}
