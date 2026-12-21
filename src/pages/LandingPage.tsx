import { ArrowRight } from 'lucide-react'
import { useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'

import { getAuthSessionStatus, subscribeAuthSession } from '../features/auth/model/authSessionStore'

export function LandingPage() {
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionStatus)
  const signedIn = session === 'authenticated'

  return (
    <main className="landing-shell">
      <section className="landing-screen">
        <header className="landing-brand">
          <img src="/logo.svg" width="119" height="26" alt="다시찾음" />
          <Link viewTransition to={signedIn ? '/home' : '/login'}>
            {signedIn ? '홈으로' : '로그인'}
          </Link>
        </header>
        <div className="landing-hero">
          <h1>
            잃어버린 물건,
            <br />
            <span>한 번만 등록하세요</span>
          </h1>
          <p>
            30일 동안 경찰청 습득물과 비교해
            <br />
            비슷한 후보가 생기면 알려드려요.
          </p>
        </div>
        <div className="landing-photo">
          <img src="/lost-items.webp" alt="" width="506" height="506" fetchPriority="high" />
        </div>
        <footer className="landing-actions">
          <Link
            viewTransition
            className="primary-button"
            to={session === 'anonymous' ? '/login' : '/search-cards/new'}
            state={session === 'anonymous' ? { from: '/search-cards/new' } : undefined}
          >
            잃어버린 물건 등록 <ArrowRight size={20} aria-hidden="true" />
          </Link>
          {signedIn ? (
            <Link viewTransition to="/search-cards">
              내 수색 보기
            </Link>
          ) : (
            <Link viewTransition to="/signup">
              이메일로 회원가입
            </Link>
          )}
        </footer>
      </section>
    </main>
  )
}
