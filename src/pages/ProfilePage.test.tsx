import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clearAccessToken, getAccessToken } from '../api/accessTokenStore'
import { ApiError } from '../api/apiError'
import { logout } from '../features/auth/api/authApi'
import { ProtectedRoute } from '../features/auth/components/ProtectedRoute'
import { getCurrentUser, saveAuthSession } from '../features/auth/model/authSessionStore'
import {
  getMyProfile,
  updateMyProfile,
  withdrawAccount,
  type UserProfile,
} from '../features/user/api/userApi'
import { LandingPage } from './LandingPage'
import { ProfilePage } from './ProfilePage'

vi.mock('../features/home/api/homeApi', () => ({
  getHomeSummary: vi.fn().mockResolvedValue({ unreadNotificationCount: 2 }),
}))

vi.mock('../features/user/api/userApi', () => ({
  getMyProfile: vi.fn(),
  updateMyProfile: vi.fn(),
  withdrawAccount: vi.fn(),
}))
vi.mock('../features/auth/api/authApi', () => ({ logout: vi.fn() }))

const mockedGetMyProfile = vi.mocked(getMyProfile)
const mockedUpdateMyProfile = vi.mocked(updateMyProfile)
const mockedLogout = vi.mocked(logout)
const mockedWithdraw = vi.mocked(withdrawAccount)

const profile: UserProfile = {
  id: 7,
  email: 'hello@example.com',
  name: '민준',
  emailNotificationEnabled: true,
}

describe('ProfilePage', () => {
  beforeEach(() => {
    clearAccessToken()
    mockedGetMyProfile.mockReset()
    mockedUpdateMyProfile.mockReset()
    mockedLogout.mockReset()
    mockedWithdraw.mockReset()
    saveAuthSession({
      user: { id: 7, email: 'hello@example.com', name: '민준' },
      accessToken: 'access-token',
      accessTokenExpiresInSeconds: 1800,
    })
  })

  it('내 정보를 조회하고 변경사항을 저장한다', async () => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockResolvedValue(profile)
    mockedUpdateMyProfile.mockResolvedValue({
      ...profile,
      name: '다시찾음',
      emailNotificationEnabled: false,
    })
    renderProfile()

    const nameInput = await screen.findByRole('textbox', { name: '이름' })
    expect(nameInput).toHaveValue('민준')
    expect(nameInput).toHaveAttribute('placeholder', '실명 또는 닉네임')
    expect(screen.getByRole('link', { name: '서비스 이용 안내' })).toHaveAttribute('href', '/guide')
    expect(screen.getByRole('link', { name: '내 정보' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByDisplayValue('hello@example.com')).toHaveAttribute('readonly')
    await user.clear(nameInput)
    await user.type(nameInput, '다시찾음')
    await user.click(screen.getByRole('checkbox', { name: /이메일 알림/ }))
    await user.click(screen.getByRole('button', { name: '변경사항 저장' }))

    expect(mockedUpdateMyProfile).toHaveBeenCalledWith({
      name: '다시찾음',
      emailNotificationEnabled: false,
    })
    expect(await screen.findByRole('status')).toHaveTextContent('내 정보를 저장했어요.')
    expect(screen.getByText('다시찾음')).toBeInTheDocument()
    expect(getCurrentUser()?.name).toBe('다시찾음')
  })

  it.each([
    ['   ', '실명 또는 닉네임을 입력해 주세요.'],
    ['가'.repeat(51), '이름은 50자 이하로 입력해 주세요.'],
  ])('이름 입력이 잘못되면 저장하지 않고 "%s" 입력값을 유지한다', async (name, message) => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockResolvedValue(profile)
    renderProfile()

    const nameInput = await screen.findByDisplayValue('민준')
    await user.clear(nameInput)
    await user.click(nameInput)
    await user.paste(name)
    await user.click(screen.getByRole('button', { name: '변경사항 저장' }))

    expect(nameInput).toHaveValue(name)
    expect(nameInput).toHaveAccessibleDescription(message)
    expect(mockedUpdateMyProfile).not.toHaveBeenCalled()
  })

  it('조회 실패 후 다시 시도할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockRejectedValueOnce(new Error('조회 실패')).mockResolvedValueOnce(profile)
    renderProfile()

    expect(await screen.findByRole('alert')).toHaveTextContent('내 정보를 불러오지 못했어요.')
    await user.click(screen.getByRole('button', { name: '다시 시도' }))

    expect(await screen.findByDisplayValue('민준')).toBeInTheDocument()
    expect(mockedGetMyProfile).toHaveBeenCalledTimes(2)
  })

  it('로그아웃 성공 시 세션을 제거하고 로그인 화면으로 이동한다', async () => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockResolvedValue(profile)
    mockedLogout.mockResolvedValue(null)
    renderProfile()

    await user.click(await screen.findByRole('button', { name: '로그아웃' }))

    expect(await screen.findByText('로그인 화면')).toBeInTheDocument()
    expect(mockedLogout).toHaveBeenCalledOnce()
    expect(getAccessToken()).toBeNull()
  })

  it('로그아웃 실패 시 세션을 유지한다', async () => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockResolvedValue(profile)
    mockedLogout.mockRejectedValue(new Error('서버 오류'))
    renderProfile()

    await user.click(await screen.findByRole('button', { name: '로그아웃' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('로그아웃하지 못했어요.')
    expect(getAccessToken()).toBe('access-token')
  })

  it('탈퇴 안내에서 동의하기 전에 제출하지 못하고 취소하면 입력을 지운다', async () => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockResolvedValue(profile)
    renderProfile()
    const open = await screen.findByRole('button', { name: '회원 탈퇴' })
    await user.click(open)
    const dialog = within(screen.getByRole('dialog'))
    expect(dialog.getByText(/복구할 수 없어요/)).toHaveTextContent(/수색카드/)
    expect(dialog.getByText(/사진/)).toBeVisible()
    const submit = dialog.getByRole('button', { name: '탈퇴하기' })
    const input = dialog.getByLabelText('현재 비밀번호')
    expect(input).toHaveAttribute('type', 'password')
    expect(input).toHaveAttribute('autocomplete', 'current-password')
    expect(submit).toBeDisabled()
    await user.type(input, 'password{Enter}')
    expect(submit).toBeDisabled()
    await user.click(dialog.getByRole('checkbox'))
    expect(submit).toBeEnabled()
    await user.click(dialog.getByRole('button', { name: '취소' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(open)
    expect(screen.getByLabelText('현재 비밀번호')).toHaveValue('')
    expect(within(screen.getByRole('dialog')).getByRole('checkbox')).not.toBeChecked()
    expect(mockedWithdraw).not.toHaveBeenCalled()
    expect(getCurrentUser()?.id).toBe(7)
  })

  it.each([
    ['USER4001', 400, /현재 비밀번호/],
    ['COMMON4004', 400, /탈퇴 동의/],
    ['COMMON4291', 429, /잠시 후/],
    ['NETWORK_ERROR', null, /확인하지 못했어요/],
  ] as const)(
    '탈퇴 실패 %s 때 세션은 유지하고 민감한 입력을 지운다',
    async (code, status, message) => {
      const user = userEvent.setup()
      mockedGetMyProfile.mockResolvedValue(profile)
      mockedWithdraw.mockRejectedValue(new ApiError('internal-error', code, status))
      renderProfile()
      await user.click(await screen.findByRole('button', { name: '회원 탈퇴' }))
      const dialog = within(screen.getByRole('dialog'))
      await user.type(dialog.getByLabelText('현재 비밀번호'), 'secret')
      await user.click(dialog.getByRole('checkbox'))
      await user.click(dialog.getByRole('button', { name: '탈퇴하기' }))
      expect(await dialog.findByRole('alert')).toHaveTextContent(message)
      expect(dialog.getByLabelText('현재 비밀번호')).toHaveValue('')
      expect(getAccessToken()).toBe('access-token')
      expect(mockedLogout).not.toHaveBeenCalled()
    },
  )

  it('탈퇴 처리 중 중복 요청을 막고 완료 시 캐시를 비운 뒤 랜딩으로 이동한다', async () => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockResolvedValue(profile)
    let finish!: (result: null) => void
    mockedWithdraw.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const client = renderProfile(true)
    client.setQueryData(['search-card', 1], { itemName: '개인 사진' })
    await user.click(await screen.findByRole('button', { name: '회원 탈퇴' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('현재 비밀번호'), ' exact password ')
    await user.click(dialog.getByRole('checkbox'))
    await user.dblClick(dialog.getByRole('button', { name: '탈퇴하기' }))
    expect(mockedWithdraw).toHaveBeenCalledExactlyOnceWith(' exact password ')
    expect(dialog.getByRole('button', { name: /탈퇴 처리 중/ })).toBeDisabled()
    expect(dialog.getByRole('button', { name: '취소' })).toBeDisabled()
    expect(getCurrentUser()?.id).toBe(7)
    finish(null)
    expect(await screen.findByRole('status')).toHaveTextContent('회원 탈퇴가 완료됐어요.')
    expect(screen.getByRole('link', { name: '로그인' })).toBeInTheDocument()
    expect(getCurrentUser()).toBeNull()
    expect(getAccessToken()).toBeNull()
    expect(client.getQueryCache().getAll()).toHaveLength(0)
    expect(client.getMutationCache().getAll()).toHaveLength(0)
    expect(mockedLogout).not.toHaveBeenCalled()
  })

  it('세션이 만료된 경우 탈퇴 완료 안내 대신 로그인을 요청한다', async () => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockResolvedValue(profile)
    mockedWithdraw.mockRejectedValue(new ApiError('expired', 'AUTH4012', 401))
    renderProfile(true)
    await user.click(await screen.findByRole('button', { name: '회원 탈퇴' }))
    const dialog = within(screen.getByRole('dialog'))
    await user.type(dialog.getByLabelText('현재 비밀번호'), 'secret')
    await user.click(dialog.getByRole('checkbox'))
    await user.click(dialog.getByRole('button', { name: '탈퇴하기' }))
    expect(await screen.findByText('로그인 화면')).toBeInTheDocument()
    expect(getAccessToken()).toBeNull()
    expect(mockedWithdraw).toHaveBeenCalledOnce()
  })

  it('탈퇴 전 프로필 저장 응답이 뒤늦게 도착해도 로그인 정보를 복구하지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetMyProfile.mockResolvedValue(profile)
    let finish!: (user: UserProfile) => void
    mockedUpdateMyProfile.mockReturnValue(
      new Promise((resolve) => {
        finish = resolve
      }),
    )
    const client = renderProfile(true)
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))
    act(clearAccessToken)
    expect(await screen.findByText('로그인 화면')).toBeInTheDocument()
    client.clear()
    await act(async () => finish(profile))
    expect(getCurrentUser()).toBeNull()
    expect(client.getQueryData(['my-profile'])).toBeUndefined()
  })
})

function renderProfile(protectedPage = false) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/profile']}>
        <Routes>
          <Route
            path="/profile"
            element={
              protectedPage ? (
                <ProtectedRoute>
                  <ProfilePage />
                </ProtectedRoute>
              ) : (
                <ProfilePage />
              )
            }
          />
          <Route path="/" element={<LandingPage />} />
          <Route path="/login" element={<p>로그인 화면</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return queryClient
}
