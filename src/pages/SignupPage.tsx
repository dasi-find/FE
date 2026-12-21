import { zodResolver } from '@hookform/resolvers/zod'
import { CircleCheck } from 'lucide-react'
import { useEffect, useState, type ChangeEvent } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import {
  confirmEmailVerification,
  sendEmailVerification,
  signup,
} from '../features/auth/api/authApi'
import { AuthField, AuthShell } from '../features/auth/components/AuthShell'
import { getAuthRedirectPath } from '../features/auth/model/authRedirect'
import { signupSchema, type SignupFormValues } from '../features/auth/model/authSchemas'
import { saveAuthSession } from '../features/auth/model/authSessionStore'

type VerificationState = {
  email: string
  verificationId: string
  verificationToken: string | null
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase()
}

export function SignupPage() {
  const navigate = useNavigate()
  const from = getAuthRedirectPath(useLocation().state)
  const [verification, setVerification] = useState<VerificationState | null>(null)
  const [remainingSeconds, setRemainingSeconds] = useState(0)
  const [isSending, setIsSending] = useState(false)
  const [isConfirming, setIsConfirming] = useState(false)
  const [serverError, setServerError] = useState<string | null>(null)
  const [verificationError, setVerificationError] = useState<string | null>(null)
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    trigger,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<SignupFormValues>({
    resolver: zodResolver(signupSchema),
    defaultValues: {
      email: '',
      verificationCode: '',
      name: '',
      password: '',
      passwordConfirm: '',
      terms: false,
      privacy: false,
      emailNotification: true,
    },
  })
  const isVerified = Boolean(verification?.verificationToken)
  const verificationAlert =
    verificationError ??
    (verification && !isVerified && remainingSeconds === 0
      ? '인증 시간이 만료되었습니다. 재전송을 눌러 주세요.'
      : null)
  const emailRegistration = register('email')

  useEffect(() => {
    if (remainingSeconds <= 0 || isVerified) return

    const timer = window.setInterval(() => {
      setRemainingSeconds((seconds) => Math.max(0, seconds - 1))
    }, 1_000)

    return () => window.clearInterval(timer)
  }, [isVerified, remainingSeconds])

  async function handleSendVerification() {
    if (!(await trigger('email'))) return

    setIsSending(true)
    setVerificationError(null)
    setVerificationMessage(null)

    try {
      const normalizedEmail = normalizeEmail(getValues('email'))
      const result = await sendEmailVerification(normalizedEmail)
      setVerification({
        email: normalizedEmail,
        verificationId: result.verificationId,
        verificationToken: null,
      })
      setRemainingSeconds(result.expiresInSeconds)
      setVerificationMessage('인증번호를 보냈습니다. 메일함을 확인해 주세요.')
    } catch (error) {
      setVerificationError(getErrorMessage(error, '인증번호를 보내지 못했습니다.'))
    } finally {
      setIsSending(false)
    }
  }

  function handleEmailChange(event: ChangeEvent<HTMLInputElement>) {
    emailRegistration.onChange(event)
    setVerificationError(null)
    if (!verification || verification.email === normalizeEmail(event.target.value)) return

    setVerification(null)
    setRemainingSeconds(0)
    setVerificationMessage('이메일이 변경되어 인증을 다시 진행해 주세요.')
  }

  async function handleConfirmVerification() {
    if (!verification || remainingSeconds <= 0) {
      setVerificationError('인증 시간이 만료되었습니다. 인증번호를 다시 받아 주세요.')
      return
    }
    if (!(await trigger('verificationCode'))) return

    setIsConfirming(true)
    setVerificationError(null)

    try {
      const result = await confirmEmailVerification(
        verification.verificationId,
        getValues('verificationCode'),
      )
      setVerification((current) =>
        current
          ? {
              ...current,
              email: normalizeEmail(result.verifiedEmail),
              verificationToken: result.verificationToken,
            }
          : current,
      )
      setVerificationMessage('이메일 인증이 완료되었습니다.')
    } catch (error) {
      setVerificationError(getErrorMessage(error, '인증번호를 확인하지 못했습니다.'))
    } finally {
      setIsConfirming(false)
    }
  }

  const onSubmit = handleSubmit(async (values) => {
    const email = normalizeEmail(values.email)
    if (!verification?.verificationToken || verification.email !== email) {
      setVerificationError('이메일 인증을 완료해 주세요.')
      return
    }

    setServerError(null)

    try {
      const result = await signup({
        email,
        verificationToken: verification.verificationToken,
        password: values.password,
        name: values.name.trim(),
        agreements: {
          terms: values.terms,
          privacy: values.privacy,
          emailNotification: values.emailNotification,
        },
      })
      saveAuthSession(result)
      navigate(from, { replace: true, viewTransition: true })
    } catch (error) {
      setServerError(getErrorMessage(error, '회원가입에 실패했습니다.'))
    }
  })

  return (
    <AuthShell title="회원가입" description="먼저 이메일을 인증해 주세요.">
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <AuthField
          id="signup-email"
          label="이메일"
          type="email"
          autoComplete="email"
          placeholder="hello@example.com"
          readOnly={isVerified || isSending || isConfirming}
          error={
            errors.email?.message ??
            (!verification && errors.verificationCode ? '이메일 인증을 완료해 주세요.' : undefined)
          }
          {...emailRegistration}
          onChange={handleEmailChange}
          action={
            isVerified ? (
              <CircleCheck className="auth-verified" size={22} aria-hidden="true" />
            ) : (
              <button
                className="auth-inline-button"
                type="button"
                onClick={handleSendVerification}
                disabled={isSending || isConfirming}
              >
                {isSending ? '전송 중…' : verification ? '재전송' : '인증 요청'}
              </button>
            )
          }
        />

        {verification && !isVerified && (
          <AuthField
            id="verification-code"
            label="인증번호"
            type="text"
            inputMode="numeric"
            autoComplete="one-time-code"
            readOnly={isSending || isConfirming}
            maxLength={6}
            placeholder="6자리 입력"
            error={errors.verificationCode?.message}
            {...register('verificationCode')}
            action={
              <>
                <span className="auth-timer" role="timer" aria-label="남은 인증 시간">
                  {formatTime(remainingSeconds)}
                </span>
                <button
                  className="auth-inline-button"
                  type="button"
                  onClick={handleConfirmVerification}
                  disabled={isSending || isConfirming || remainingSeconds <= 0}
                >
                  {isConfirming ? '확인 중…' : '확인'}
                </button>
              </>
            }
          />
        )}

        {verificationAlert ? (
          <p className="auth-alert" role="alert">
            {verificationAlert}
          </p>
        ) : (
          verificationMessage && (
            <p className={isVerified ? 'auth-success' : 'auth-help'} role="status">
              {verificationMessage}
            </p>
          )
        )}

        <AuthField
          id="signup-name"
          label="표시명"
          type="text"
          autoComplete="nickname"
          placeholder="서비스에서 사용할 이름"
          error={errors.name?.message}
          {...register('name')}
        />
        <AuthField
          id="signup-password"
          label="비밀번호"
          type="password"
          autoComplete="new-password"
          placeholder="8자 이상"
          error={errors.password?.message}
          {...register('password')}
        />
        <AuthField
          id="signup-password-confirm"
          label="비밀번호 확인"
          type="password"
          autoComplete="new-password"
          placeholder="비밀번호를 다시 입력해 주세요"
          error={errors.passwordConfirm?.message}
          {...register('passwordConfirm')}
        />

        <fieldset className="auth-agreements">
          <legend>약관 동의</legend>
          <label>
            <input
              type="checkbox"
              aria-invalid={Boolean(errors.terms)}
              aria-describedby={errors.terms ? 'terms-error' : undefined}
              {...register('terms')}
            />
            <span>[필수] 이용약관에 동의합니다.</span>
          </label>
          {errors.terms && (
            <small id="terms-error" className="auth-field-error">
              {errors.terms.message}
            </small>
          )}
          <label>
            <input
              type="checkbox"
              aria-invalid={Boolean(errors.privacy)}
              aria-describedby={errors.privacy ? 'privacy-error' : undefined}
              {...register('privacy')}
            />
            <span>[필수] 개인정보 처리방침에 동의합니다.</span>
          </label>
          {errors.privacy && (
            <small id="privacy-error" className="auth-field-error">
              {errors.privacy.message}
            </small>
          )}
          <label>
            <input type="checkbox" {...register('emailNotification')} />
            <span>[선택] 새 후보 알림을 이메일로 받습니다.</span>
          </label>
        </fieldset>

        {serverError && (
          <p className="auth-alert" role="alert">
            {serverError}
          </p>
        )}

        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? '계정 만드는 중...' : '회원가입 완료'}
        </button>
        <p className="auth-switch">
          이미 계정이 있나요?{' '}
          <Link viewTransition to="/login" state={{ from }}>
            로그인
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}

function formatTime(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function getErrorMessage(error: unknown, fallback: string) {
  return error instanceof Error ? error.message : fallback
}
