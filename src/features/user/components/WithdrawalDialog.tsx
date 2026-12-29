import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'

import { ApiError } from '../../../api/apiError'
import {
  clearAuthSession,
  completeWithdrawal,
  getCurrentUser,
} from '../../auth/model/authSessionStore'
import { announceWithdrawal } from '../../auth/model/withdrawalChannel'
import { withdrawAccount } from '../api/userApi'

export function WithdrawalDialog({ userId, dismiss }: { userId: number; dismiss: () => void }) {
  const navigate = useNavigate()
  const client = useQueryClient()
  const dialog = useRef<HTMLDialogElement>(null)
  const [password, setPassword] = useState('')
  const [confirmed, setConfirmed] = useState(false)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const canSubmit = password.trim().length > 0 && confirmed && !pending

  useEffect(() => {
    const sheet = dialog.current
    if (!sheet) return
    if (!sheet.showModal) sheet.open = true
    else sheet.showModal()
    return () => sheet.close?.()
  }, [])

  const cancel = () => {
    if (pending) return
    dialog.current?.close?.()
    dismiss()
  }

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit || getCurrentUser()?.id !== userId) return
    setError('')
    setPending(true)
    setPassword('')
    try {
      await withdrawAccount(password)
    } catch (cause) {
      if (getCurrentUser()?.id !== userId) return
      if (cause instanceof ApiError && cause.status === 401) {
        clearAuthSession()
        client.clear()
        navigate('/login', { replace: true, state: { from: '/profile' } })
        return
      }
      setPending(false)
      setError(withdrawalError(cause))
      return
    }

    announceWithdrawal(userId)
    if (getCurrentUser()?.id !== userId) return
    completeWithdrawal()
    client.clear()
  }

  return (
    <dialog
      ref={dialog}
      className="search-action-sheet"
      aria-labelledby="withdraw-title"
      aria-describedby="withdraw-info"
      onCancel={(event) => {
        event.preventDefault()
        cancel()
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) cancel()
      }}
    >
      <form onSubmit={submit} aria-busy={pending}>
        <h2 id="withdraw-title">Refind를 탈퇴할까요?</h2>
        <p id="withdraw-info">
          계정과 수색카드, 추천 후보, 알림이 삭제되며 복구할 수 없어요.
          <br />
          첨부한 사진은 순차적으로 삭제돼요.
        </p>
        <div className="withdraw-fields">
          <label className="auth-field">
            현재 비밀번호
            <span className="auth-control">
              <input
                type="password"
                autoComplete="current-password"
                value={password}
                required
                disabled={pending}
                onChange={(event) => {
                  setPassword(event.target.value)
                  setError('')
                }}
              />
            </span>
          </label>
          <div className="auth-agreements">
            <label>
              <input
                type="checkbox"
                checked={confirmed}
                required
                disabled={pending}
                onChange={(event) => setConfirmed(event.target.checked)}
              />
              안내를 확인했고 회원 탈퇴에 동의해요.
            </label>
          </div>
        </div>
        {error && (
          <p role="alert" className="search-submit-error">
            {error}
          </p>
        )}
        <div className="search-action-buttons">
          <button type="button" disabled={pending} onClick={cancel}>
            취소
          </button>
          <button type="submit" className="is-destructive" disabled={!canSubmit}>
            {pending ? '탈퇴 처리 중...' : '탈퇴하기'}
          </button>
        </div>
      </form>
    </dialog>
  )
}

function withdrawalError(error: unknown) {
  if (error instanceof ApiError) {
    if (error.code === 'USER4001') return '현재 비밀번호가 일치하지 않아요.'
    if (error.code === 'COMMON4001' || error.code === 'COMMON4004')
      return '현재 비밀번호와 탈퇴 동의를 확인해 주세요.'
    if (error.status === 429) return '시도 횟수를 초과했어요. 잠시 후 다시 시도해 주세요.'
  }
  return '탈퇴 처리 결과를 확인하지 못했어요. 잠시 후 로그인 상태를 확인해 주세요.'
}
