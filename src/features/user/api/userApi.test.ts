import { beforeEach, describe, expect, it, vi } from 'vitest'

import { httpClient } from '../../../api/httpClient'
import { getMyProfile, updateMyProfile, withdrawAccount, type UserProfile } from './userApi'

vi.mock('../../../api/httpClient', () => ({
  httpClient: { get: vi.fn(), patch: vi.fn(), post: vi.fn() },
}))

const mockedGet = vi.mocked(httpClient.get)
const mockedPatch = vi.mocked(httpClient.patch)
const mockedPost = vi.mocked(httpClient.post)

const profile: UserProfile = {
  id: 7,
  email: 'hello@example.com',
  name: '민준',
  emailNotificationEnabled: true,
}

describe('userApi', () => {
  beforeEach(() => {
    mockedGet.mockReset()
    mockedPatch.mockReset()
    mockedPost.mockReset()
  })

  it('현재 사용자 정보를 조회한다', async () => {
    mockedGet.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result: profile },
    })

    await expect(getMyProfile()).resolves.toEqual(profile)
    expect(mockedGet).toHaveBeenCalledWith('/v1/users/me')
  })

  it('탈퇴 확인과 현재 비밀번호만 보내고 만료된 세션으로 재전송하지 않는다', async () => {
    mockedPost.mockResolvedValue({
      data: { isSuccess: true, code: 'COMMON2001', message: '성공', result: null },
    })
    await expect(withdrawAccount(' exact password ')).resolves.toBeNull()
    expect(mockedPost).toHaveBeenCalledWith(
      '/v1/users/me/withdrawal',
      { password: ' exact password ', confirmed: true },
      { skipAuthRefresh: true },
    )
  })

  it('서버의 성공 확인 없이는 탈퇴 완료로 처리하지 않는다', async () => {
    mockedPost.mockResolvedValue({ data: '<html>unavailable</html>' })
    await expect(withdrawAccount('test password')).rejects.toThrow()
  })

  it('이름과 이메일 알림 설정을 수정한다', async () => {
    const request = { name: '새 이름', emailNotificationEnabled: false }
    mockedPatch.mockResolvedValue({
      data: {
        isSuccess: true,
        code: 'COMMON2001',
        message: '성공',
        result: { ...profile, ...request },
      },
    })

    await expect(updateMyProfile(request)).resolves.toMatchObject(request)
    expect(mockedPatch).toHaveBeenCalledWith('/v1/users/me', request)
  })
})
