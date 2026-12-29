import { useQueryClient } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { clearAccessToken } from '../../api/accessTokenStore'
import {
  clearAuthSession,
  getCurrentUser,
  saveRestoredAuthSession,
  updateCurrentUser,
} from '../../features/auth/model/authSessionStore'
import { AppProviders } from './AppProviders'

vi.mock('../../features/auth/model/restoreAuthSession', () => ({ restoreAuthSession: vi.fn() }))

const user = { id: 1, name: '민준', email: 'one@example.com' }
const key = ['my-profile']

describe('AppProviders', () => {
  afterEach(clearAuthSession)

  it('로그아웃 없이 계정이 변경되어도 기존 사용자의 캐시를 즉시 제거한다', () => {
    saveRestoredAuthSession(user, 'first')
    const { result } = renderHook(() => useQueryClient(), { wrapper: AppProviders })
    result.current.setQueryData(key, user)

    saveRestoredAuthSession({ id: 2, name: '지수', email: 'two@example.com' }, 'second')
    expect(result.current.getQueryData(key)).toBeUndefined()
  })

  it('다른 탭에서 같은 계정이 탈퇴하면 현재 탭의 캐시와 인증 상태를 지운다', async () => {
    saveRestoredAuthSession(user, 'first')
    const { result } = renderHook(() => useQueryClient(), { wrapper: AppProviders })
    result.current.setQueryData(key, user)
    const channel = new BroadcastChannel('refind.account-withdrawn')
    try {
      channel.postMessage(user.id)
      await waitFor(() => expect(getCurrentUser()).toBeNull())
      expect(result.current.getQueryData(key)).toBeUndefined()
    } finally {
      channel.close()
    }
  })

  it('다른 계정의 탈퇴 안내는 무시한다', async () => {
    saveRestoredAuthSession(user, 'first')
    const { result } = renderHook(() => useQueryClient(), { wrapper: AppProviders })
    result.current.setQueryData(key, user)
    const channel = new BroadcastChannel('refind.account-withdrawn')
    const observer = new BroadcastChannel('refind.account-withdrawn')
    try {
      const received = new Promise((resolve) => {
        observer.onmessage = resolve
      })
      channel.postMessage(2)
      await received
      expect(getCurrentUser()).toEqual(user)
      expect(result.current.getQueryData(key)).toEqual(user)
    } finally {
      observer.close()
      channel.close()
    }
  })

  it('같은 계정의 정보 수정 시 캐시를 유지하고 세션 만료 시 제거한다', () => {
    const { result } = renderHook(() => useQueryClient(), { wrapper: AppProviders })
    saveRestoredAuthSession(user, 'first')
    const updated = { ...user, name: '다시찾음' }
    result.current.setQueryData(key, updated)

    updateCurrentUser(updated)
    expect(result.current.getQueryData(key)).toEqual(updated)

    clearAccessToken()
    expect(result.current.getQueryData(key)).toBeUndefined()
  })
})
