import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clearAccessToken, getAccessToken } from '../api/accessTokenStore'
import { login } from '../features/auth/api/authApi'
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute'
import { clearAuthSession } from '../features/auth/model/authSessionStore'
import { LoginPage } from './LoginPage'

vi.mock('../features/auth/api/authApi', () => ({ login: vi.fn() }))

const mockedLogin = vi.mocked(login)

describe('LoginPage', () => {
  beforeEach(() => {
    clearAccessToken()
    mockedLogin.mockReset()
  })

  it('필수 입력값을 검증한다', async () => {
    const user = userEvent.setup()
    renderLogin()

    await user.click(screen.getByRole('button', { name: '로그인' }))

    expect(await screen.findByText('이메일을 입력해 주세요.')).toBeInTheDocument()
    expect(screen.getByText('비밀번호를 입력해 주세요.')).toBeInTheDocument()
    expect(mockedLogin).not.toHaveBeenCalled()
  })

  it('로그인을 제출하지 않고 비밀번호를 확인한 뒤 다시 숨긴다', async () => {
    const user = userEvent.setup()
    renderLogin()

    const password = screen.getByLabelText('비밀번호')
    await user.type(password, 'password123')
    expect(password).toHaveAttribute('type', 'password')
    await user.click(screen.getByRole('button', { name: '비밀번호 보기' }))
    expect(password).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: '비밀번호 숨기기' }))
    expect(password).toHaveAttribute('type', 'password')
    expect(password).toHaveValue('password123')
    expect(mockedLogin).not.toHaveBeenCalled()
  })

  it('비로그인 상태로 이메일의 후보 링크를 열면 로그인 후 그 후보로 복귀한다', async () => {
    clearAuthSession()
    const user = userEvent.setup()
    mockedLogin.mockResolvedValue({
      user: { id: 7, email: 'test@example.com', name: '테스트' },
      accessToken: 'test-token',
      accessTokenExpiresInSeconds: 1800,
    })
    renderLogin('/candidates/301')

    await user.type(await screen.findByLabelText('이메일'), 'test@example.com')
    await user.type(screen.getByLabelText('비밀번호'), 'password123')
    await user.click(screen.getByRole('button', { name: '로그인' }))

    expect(await screen.findByText('/candidates/301')).toBeInTheDocument()
  })

  it.each([
    ['/home?from=mail#updates', '/home?from=mail#updates'],
    ['/search-cards/new', '/search-cards/new'],
    ['//example.com', '/home'],
    ['/\\example.com', '/home'],
  ])(
    '로그인에 성공하면 토큰을 저장하고 복귀 경로 %s를 검증해 %s로 이동한다',
    async (from, expected) => {
      const user = userEvent.setup()
      mockedLogin.mockResolvedValue({
        user: { id: 7, email: 'hello@example.com', name: '민준' },
        accessToken: 'access-token',
        accessTokenExpiresInSeconds: 1800,
      })
      renderLogin('/login', { from })

      await user.type(screen.getByLabelText('이메일'), 'hello@example.com')
      await user.type(screen.getByLabelText('비밀번호'), 'password123')
      await user.click(screen.getByRole('button', { name: '로그인' }))

      expect(await screen.findByText(expected)).toBeInTheDocument()
      expect(mockedLogin).toHaveBeenCalledWith({
        email: 'hello@example.com',
        password: 'password123',
      })
      expect(getAccessToken()).toBe('access-token')
    },
  )
})

function renderLogin(initialEntry = '/login', state?: { from: string }) {
  render(
    <MemoryRouter initialEntries={[{ pathname: initialEntry, state }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route
          path="/candidates/:candidateId"
          element={
            <ProtectedRoute>
              <LoginDestination />
            </ProtectedRoute>
          }
        />
        <Route path="*" element={<LoginDestination />} />
      </Routes>
    </MemoryRouter>,
  )
}

function LoginDestination() {
  const { pathname, search, hash } = useLocation()
  return <p>{pathname + search + hash}</p>
}
