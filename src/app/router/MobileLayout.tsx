import { useLayoutEffect, useRef } from 'react'
import { Outlet, useLocation, useNavigate, useNavigationType } from 'react-router-dom'

import { navigationMotion } from './navigationMotion'
import type { BackNavigation } from './useBack'

const currentIndex = () => window.history.state?.idx ?? 0
function scrollContainer(screen: HTMLElement) {
  return screen.querySelector<HTMLElement>('[data-tab-scroll], .candidate-page-content') ?? screen
}

export function MobileLayout() {
  const { pathname, search, key } = useLocation()
  const action = useNavigationType()
  const navigate = useNavigate()
  const previous = useRef({ pathname, index: currentIndex() })
  const entries = useRef(new Map<number, { path: string; key: string; top: number }>())

  // Never pop the user out of the app when opening a link from email.
  const pop: BackNavigation = (destination) => {
    if (entries.current.get(currentIndex() - 1)?.path !== destination) return false
    navigate(-1)
    return true
  }

  useLayoutEffect(() => {
    const index = currentIndex()
    const history = entries.current
    const motion = navigationMotion(
      previous.current.pathname,
      pathname,
      action === 'POP' && index < previous.current.index,
    )
    previous.current = { pathname, index }
    document.documentElement.dataset.motion = motion
    const screen = document.querySelector<HTMLElement>('main > section')
    const saved = history.get(index)
    const top = saved?.key === key ? saved.top : 0
    history.set(index, { key, path: pathname + search, top })
    if (top && screen) scrollContainer(screen).scrollTop = top
    if (screen && motion !== 'none') {
      if (motion !== 'tab') {
        screen.tabIndex = -1
        screen.focus({ preventScroll: true })
      }
      if (
        !document.startViewTransition &&
        screen.animate &&
        !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ) {
        const start = {
          push: 'translateX(15%)',
          back: 'translateX(-10%)',
          present: 'translateY(18%)',
          dismiss: 'translateY(-5%)',
          tab: 'none',
        }[motion]
        screen.animate(
          [
            { transform: start, opacity: 0.55 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: motion === 'tab' ? 150 : 285, easing: 'cubic-bezier(.2,.78,.2,1)' },
        )
      }
    }
    // During unmount the browser may already have discarded the old element's geometry.
    const remember = (event: Event) => {
      const currentScreen = screen ?? document.querySelector<HTMLElement>('main > section')
      if (currentScreen && event.target === scrollContainer(currentScreen))
        history.set(index, {
          key,
          path: pathname + search,
          top: (event.target as HTMLElement).scrollTop,
        })
    }
    document.addEventListener('scroll', remember, true)
    return () => document.removeEventListener('scroll', remember, true)
  }, [pathname, search, action, key])

  return <Outlet context={pop} />
}
