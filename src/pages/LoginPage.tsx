import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router-dom'

import { login } from '../features/auth/api/authApi'
import { AuthField, AuthShell } from '../features/auth/components/AuthShell'
import { getAuthRedirectPath } from '../features/auth/model/authRedirect'
import { loginSchema, type LoginFormValues } from '../features/auth/model/authSchemas'
import { saveAuthSession } from '../features/auth/model/authSessionStore'

export function LoginPage() {
  const navigate = useNavigate()
  const from = getAuthRedirectPath(useLocation().state)
  const [serverError, setServerError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null)

    try {
      const result = await login({ email: values.email.trim(), password: values.password })
      saveAuthSession(result)
      navigate(from, { replace: true, viewTransition: true })
    } catch (error) {
      setServerError(getErrorMessage(error))
    }
  })

  return (
    <AuthShell title="로그인" description="내 수색카드와 새 후보를 확인하세요.">
      <form className="auth-form" onSubmit={onSubmit} noValidate>
        <AuthField
          id="login-email"
          label="이메일"
          type="email"
          autoComplete="email"
          placeholder="hello@example.com"
          error={errors.email?.message}
          {...register('email')}
        />
        <AuthField
          id="login-password"
          label="비밀번호"
          type="password"
          autoComplete="current-password"
          placeholder="비밀번호를 입력해 주세요"
          error={errors.password?.message}
          {...register('password')}
        />

        {serverError && (
          <p className="auth-alert" role="alert">
            {serverError}
          </p>
        )}

        <button className="auth-submit" type="submit" disabled={isSubmitting}>
          {isSubmitting ? '로그인 중...' : '로그인'}
        </button>
        <p className="auth-switch">
          처음이신가요?{' '}
          <Link viewTransition to="/signup" state={{ from }}>
            이메일로 회원가입
          </Link>
        </p>
      </form>
    </AuthShell>
  )
}

function getErrorMessage(error: unknown) {
  return error instanceof Error ? error.message : '로그인에 실패했습니다. 다시 시도해 주세요.'
}
