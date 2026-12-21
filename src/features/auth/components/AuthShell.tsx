import { ChevronLeft, Eye, EyeOff } from 'lucide-react'
import { useState, type ComponentProps, type PropsWithChildren, type ReactNode } from 'react'
import { Link } from 'react-router-dom'

import { BackLink } from '../../../app/router/BackLink'

type AuthShellProps = PropsWithChildren<{
  title: string
  description: string
}>

export function AuthShell({ title, description, children }: AuthShellProps) {
  return (
    <main className="auth-shell">
      <section className="auth-screen">
        <header className="auth-topbar">
          <BackLink className="auth-back" to="/" aria-label="랜딩으로 돌아가기">
            <ChevronLeft size={27} aria-hidden="true" />
          </BackLink>
          <Link viewTransition className="auth-brand" to="/" aria-label="다시찾음 홈">
            <img src="/logo.svg" alt="다시찾음" width={112} />
          </Link>
        </header>

        <div className="auth-content">
          <h1>{title}</h1>
          <p>{description}</p>
          {children}
        </div>
      </section>
    </main>
  )
}

type AuthFieldProps = ComponentProps<'input'> & {
  id: string
  label: string
  error?: string
  action?: ReactNode
}

export function AuthField({ id, label, type, error, action, ...props }: AuthFieldProps) {
  const [visible, setVisible] = useState(false)

  return (
    <div className="auth-field">
      <label htmlFor={id}>{label}</label>
      <div className="auth-control">
        <input
          {...props}
          id={id}
          type={visible ? 'text' : type}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${id}-error` : undefined}
        />
        {type === 'password' && (
          <button
            className="auth-reveal"
            type="button"
            aria-label={`${label} ${visible ? '숨기기' : '보기'}`}
            onClick={() => setVisible(!visible)}
          >
            {visible ? (
              <EyeOff size={20} aria-hidden="true" />
            ) : (
              <Eye size={20} aria-hidden="true" />
            )}
          </button>
        )}
        {action}
      </div>
      {error && (
        <small id={`${id}-error`} className="auth-field-error">
          {error}
        </small>
      )}
    </div>
  )
}
