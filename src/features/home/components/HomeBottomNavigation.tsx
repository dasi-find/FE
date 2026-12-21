import { skipToken, useQuery } from '@tanstack/react-query'
import { Bell, House, Layers, UserRound } from 'lucide-react'
import { Link } from 'react-router-dom'

import type { NotificationUnreadCountResult } from '../../notification/api/notificationApi'
import { getHomeSummary } from '../api/homeApi'

const tabs = [
  { id: 'home', title: '홈', to: '/home', icon: House },
  { id: 'search', title: '내 수색', to: '/search-cards', icon: Layers },
  { id: 'notifications', title: '알림', to: '/notifications', icon: Bell },
  { id: 'profile', title: '내 정보', to: '/profile', icon: UserRound },
] as const

type HomeBottomNavigationProps = {
  active: (typeof tabs)[number]['id']
  unreadNotificationCount?: number
}

export function HomeBottomNavigation({
  active,
  unreadNotificationCount,
}: HomeBottomNavigationProps) {
  const home = useQuery({
    queryKey: ['home-summary'],
    queryFn: getHomeSummary,
    enabled: active === 'profile' || active === 'search',
    retry: false,
    select: (data) => data.unreadNotificationCount,
  })
  const count = useQuery({
    queryKey: ['notifications', 'unread-count'],
    queryFn: skipToken,
    select: (data: NotificationUnreadCountResult) => data.unreadCount,
  })
  const unread =
    unreadNotificationCount ??
    (count.dataUpdatedAt > home.dataUpdatedAt ? count.data : home.data) ??
    0
  return (
    <nav className="home-bottom-nav" aria-label="주요 메뉴">
      {tabs.map(({ id, title, to, icon: Icon }) => (
        <Link
          key={id}
          to={to}
          viewTransition
          aria-current={active === id ? 'page' : undefined}
          aria-label={title}
          aria-describedby={
            id === 'notifications' && unread > 0 ? 'tab-unread-description' : undefined
          }
          className="home-nav-item"
          onClick={
            active === id
              ? (event) => {
                  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
                  event.preventDefault()
                  const screen = event.currentTarget.closest('section')
                  const content = screen?.querySelector<HTMLElement>('[data-tab-scroll]') ?? screen
                  content?.scrollTo?.({
                    top: 0,
                    behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
                      ? 'instant'
                      : 'smooth',
                  })
                }
              : undefined
          }
        >
          {active === id && <span aria-hidden="true" className="nav-highlight" />}
          <span className="home-nav-icon" aria-hidden="true">
            <Icon size={23} strokeWidth={active === id ? 2.35 : 1.85} />
            {id === 'notifications' && unread > 0 && <b>{unread > 99 ? '99+' : unread}</b>}
          </span>
          {title}
        </Link>
      ))}
      {unread > 0 && (
        <span id="tab-unread-description" hidden>
          읽지 않은 알림 {unread}개
        </span>
      )}
    </nav>
  )
}
