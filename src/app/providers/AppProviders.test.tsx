import { useQueryClient } from '@tanstack/react-query'
import { renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { clearAccessToken } from '../../api/accessTokenStore'
import {
  clearAuthSession,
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
