import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter, MemoryRouter, RouterProvider } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { getAuthRedirectPath } from '../features/auth/model/authRedirect'
import {
  beginAuthSessionRestore,
  clearAuthSession,
  saveAuthSession,
} from '../features/auth/model/authSessionStore'
import { LandingPage } from './LandingPage'

describe('LandingPage', () => {
  afterEach(clearAuthSession)
  it('비로그인 상태에서는 하단 기본 버튼으로만 로그인하고 로그인 후 홈으로 이동한다', async () => {
    clearAuthSession()
    const user = userEvent.setup()
    const router = createMemoryRouter([
      { path: '/', element: <LandingPage /> },
      { path: '/login', element: <h1>로그인</h1> },
    ])
    render(<RouterProvider router={router} />)
    expect(screen.getByText('Refind')).toBeInTheDocument()
    expect(screen.queryByAltText('')).not.toBeInTheDocument()
    expect(
      screen.getByRole('heading', { name: /잃어버린 물건.*한 번만 등록하세요/ }),
    ).toBeInTheDocument()
    expect(screen.getByText(/30일 동안 경찰청 습득물과 비교/)).toBeInTheDocument()
    const login = screen.getByRole('link', { name: '로그인' })
    expect(screen.getByRole('link', { name: '이용 안내' })).toHaveAttribute('href', '/guide')
    expect(login).toHaveClass('primary-button')
    expect(login.closest('footer')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: '잃어버린 물건 등록' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '이메일로 회원가입' })).toHaveAttribute(
      'href',
      '/signup',
    )

    await user.click(login)
    expect(router.state.location.pathname).toBe('/login')
    expect(getAuthRedirectPath(router.state.location.state)).toBe('/home')
  })

  it('세션 확인 중에도 로그인 버튼이 수색카드 등록으로 연결되지 않는다', () => {
    beginAuthSessionRestore()
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login')
  })

  it('로그인 후에는 물건 등록, 홈, 내 수색으로 이어진다', () => {
    saveAuthSession({
      user: { id: 1, email: 'user@example.com', name: '유저' },
      accessToken: 'test',
      accessTokenExpiresInSeconds: 1800,
    })
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    expect(screen.queryByRole('link', { name: '로그인' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: '잃어버린 물건 등록' })).toHaveAttribute(
      'href',
      '/search-cards/new',
    )
    expect(screen.getByRole('link', { name: '홈으로' })).toHaveAttribute('href', '/home')
    expect(screen.getByRole('link', { name: '내 수색 보기' })).toHaveAttribute(
      'href',
      '/search-cards',
    )
  })
})
