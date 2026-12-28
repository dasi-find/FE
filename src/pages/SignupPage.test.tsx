import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { clearAccessToken, getAccessToken } from '../api/accessTokenStore'
import {
  confirmEmailVerification,
  sendEmailVerification,
  signup,
} from '../features/auth/api/authApi'
import { LoginPage } from './LoginPage'
import { SignupPage } from './SignupPage'

vi.mock('../features/auth/api/authApi', () => ({
  confirmEmailVerification: vi.fn(),
  sendEmailVerification: vi.fn(),
  signup: vi.fn(),
}))

const mockedConfirmEmailVerification = vi.mocked(confirmEmailVerification)
const mockedSendEmailVerification = vi.mocked(sendEmailVerification)
const mockedSignup = vi.mocked(signup)

describe('SignupPage', () => {
  beforeEach(() => {
    clearAccessToken()
    mockedConfirmEmailVerification.mockReset()
    mockedSendEmailVerification.mockReset()
    mockedSignup.mockReset()
  })

  it('인증번호를 요청하지 않고 제출하면 이메일 입력란에 인증 안내를 표시한다', async () => {
    const user = userEvent.setup()
    renderSignup()

    const email = screen.getByLabelText('이메일')
    await user.type(email, 'hello@example.com')
    await user.click(screen.getByRole('button', { name: '회원가입 완료' }))

    expect(await screen.findByText('이메일 인증을 완료해 주세요.')).toBeInTheDocument()
    expect(email).toHaveAccessibleDescription('이메일 인증을 완료해 주세요.')
    expect(mockedSignup).not.toHaveBeenCalled()
  })

  it('인증 시간이 만료되면 재전송으로 다시 인증할 수 있다', async () => {
    const user = userEvent.setup()
    mockedSendEmailVerification
      .mockResolvedValueOnce({ verificationId: 'expired', expiresInSeconds: 0 })
      .mockResolvedValueOnce({ verificationId: 'fresh', expiresInSeconds: 300 })
    renderSignup()

    await user.type(screen.getByLabelText('이메일'), 'hello@example.com')
    await user.click(screen.getByRole('button', { name: '인증 요청' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('인증 시간이 만료되었습니다.')
    expect(screen.getByRole('button', { name: '확인' })).toBeDisabled()

    await user.click(screen.getByRole('button', { name: '재전송' }))
    expect(await screen.findByRole('timer')).toHaveTextContent('5:00')
    expect(screen.getByRole('button', { name: '확인' })).toBeEnabled()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('소문자 주소로 인증을 요청하고 확인 중에는 번호를 잠근다', async () => {
    const user = userEvent.setup()
    mockedSendEmailVerification.mockResolvedValue({
      verificationId: 'ev_request',
      expiresInSeconds: 300,
    })
    mockedConfirmEmailVerification.mockReturnValue(new Promise(() => {}))
    renderSignup()

    await user.type(screen.getByLabelText('이메일'), 'Hello@EXAMPLE.com')
    await user.click(screen.getByRole('button', { name: '인증 요청' }))
    expect(mockedSendEmailVerification).toHaveBeenCalledWith('hello@example.com')

    const code = await screen.findByLabelText('인증번호')
    await user.type(code, '123456')
    await user.click(screen.getByRole('button', { name: '확인' }))
    expect(code).toHaveAttribute('readonly')
    expect(screen.getByLabelText('이메일')).toHaveAttribute('readonly')
  })

  it('선택 이메일 알림의 초기값은 수신 거부다', () => {
    renderSignup()
    expect(screen.getByRole('checkbox', { name: /선택/ })).not.toBeChecked()
  })

  it.each([
    {
      name: '김민준',
      from: undefined,
      destination: '가입 후 홈',
      verifiedEmail: 'hello@example.com',
    },
    {
      name: 'blue곰7',
      from: '/search-cards/new',
      destination: '수색카드 등록',
      verifiedEmail: 'HELLO@example.com',
    },
    {
      name: '수색중',
      from: '/candidates/321',
      destination: '원래 후보',
      verifiedEmail: 'hello@example.com',
    },
  ])(
    '인증 후 이름에 $name 입력 시 가입을 완료하고 $destination 화면으로 이동한다',
    async ({ name, from, destination, verifiedEmail }) => {
      const user = userEvent.setup()
      mockedSendEmailVerification.mockResolvedValue({
        verificationId: 'ev_request',
        expiresInSeconds: 300,
      })
      mockedConfirmEmailVerification.mockResolvedValue({
        verificationToken: 'evt_token',
        verifiedEmail,
      })
      mockedSignup.mockResolvedValue({
        user: { id: 7, email: 'hello@example.com', name },
        accessToken: 'signup-access-token',
        accessTokenExpiresInSeconds: 1800,
      })
      renderSignup(from)
      if (from) {
        await user.click(screen.getByRole('link', { name: '로그인' }))
        await user.click(screen.getByRole('link', { name: '이메일로 회원가입' }))
      }

      await user.type(screen.getByLabelText('이메일'), 'Hello@Example.COM')
      await user.click(screen.getByRole('button', { name: '인증 요청' }))

      expect(
        await screen.findByText('인증번호를 보냈습니다. 메일함을 확인해 주세요.'),
      ).toBeInTheDocument()
      expect(screen.getByText('5:00')).toBeInTheDocument()

      await user.type(screen.getByLabelText(/인증번호/), '123456')
      await user.click(screen.getByRole('button', { name: '확인' }))

      expect(await screen.findByText('이메일 인증이 완료되었습니다.')).toBeInTheDocument()
      const nameInput = screen.getByRole('textbox', { name: '이름' })
      expect(nameInput).toHaveAttribute('placeholder', '실명 또는 닉네임')
      await user.type(nameInput, ` ${name} `)
      await user.type(screen.getByLabelText('비밀번호', { selector: 'input' }), 'password123')
      await user.type(screen.getByLabelText('비밀번호 확인'), 'password123')
      await user.click(screen.getByLabelText('[필수] 이용약관에 동의합니다.'))
      if (from) {
        await user.click(screen.getByRole('checkbox', { name: /선택/ }))
      }
      await user.click(screen.getByLabelText('[필수] 개인정보 처리방침에 동의합니다.'))
      await user.click(screen.getByRole('button', { name: '회원가입 완료' }))

      expect(await screen.findByText(destination)).toBeInTheDocument()
      expect(mockedSignup).toHaveBeenCalledWith({
        email: 'hello@example.com',
        verificationToken: 'evt_token',
        password: 'password123',
        name,
        agreements: { terms: true, privacy: true, emailNotification: Boolean(from) },
      })
      expect(getAccessToken()).toBe('signup-access-token')
    },
  )
})

function renderSignup(from?: string) {
  render(
    <MemoryRouter initialEntries={[{ pathname: '/signup', state: { from } }]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/home" element={<p>가입 후 홈</p>} />
        <Route path="/search-cards/new" element={<p>수색카드 등록</p>} />
        <Route path="/candidates/321" element={<p>원래 후보</p>} />
      </Routes>
    </MemoryRouter>,
  )
}
