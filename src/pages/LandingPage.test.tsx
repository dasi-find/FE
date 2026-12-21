import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, describe, expect, it } from 'vitest'
import { clearAuthSession, saveAuthSession } from '../features/auth/model/authSessionStore'
import { LandingPage } from './LandingPage'

describe('LandingPage', () => {
  afterEach(clearAuthSession)
  it('비로그인 수색 시작은 로그인으로, 로그인과 가입은 각 화면으로 연결한다', () => {
    clearAuthSession()
    render(
      <MemoryRouter>
        <LandingPage />
      </MemoryRouter>,
    )
    expect(
      screen.getByRole('heading', { name: /잃어버린 물건.*한 번만 등록하세요/ }),
    ).toBeInTheDocument()
    expect(screen.getByText(/30일 동안 경찰청 습득물과 비교/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '잃어버린 물건 등록' })).toHaveAttribute(
      'href',
      '/login',
    )
    expect(screen.getByRole('link', { name: '로그인' })).toHaveAttribute('href', '/login')
    expect(screen.getByRole('link', { name: '이메일로 회원가입' })).toHaveAttribute(
      'href',
      '/signup',
    )
  })
  it('로그인 후에는 홈과 내 수색으로 이어진다', () => {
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
