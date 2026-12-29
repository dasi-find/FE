import { ArrowRight } from 'lucide-react'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { Link } from 'react-router-dom'

import {
  clearAuthSession,
  getAuthSessionStatus,
  subscribeAuthSession,
} from '../features/auth/model/authSessionStore'

export function LandingPage() {
  const session = useSyncExternalStore(subscribeAuthSession, getAuthSessionStatus)
  const [withdrawn] = useState(session === 'withdrawn')
  useEffect(() => {
    if (session === 'withdrawn') clearAuthSession()
  }, [session])
  const signedIn = session === 'authenticated'

  return (
    <main className="landing-shell">
      <section className="landing-screen">
        <header className="landing-brand">
          <span className="app-name">Refind</span>
          {signedIn ? (
            <Link viewTransition to="/home">
              홈으로
            </Link>
          ) : (
            <Link viewTransition to="/guide">
              이용 안내
            </Link>
          )}
        </header>
        {!signedIn && withdrawn && (
          <p className="withdrawal-complete" role="status">
            회원 탈퇴가 완료됐어요.
          </p>
        )}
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
        <footer className="landing-actions">
          <Link
            viewTransition
            className="primary-button"
            to={signedIn ? '/search-cards/new' : '/login'}
          >
            {signedIn ? '잃어버린 물건 등록' : '로그인'} <ArrowRight size={20} aria-hidden="true" />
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
