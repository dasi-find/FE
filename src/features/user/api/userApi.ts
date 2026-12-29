import { httpClient } from '../../../api/httpClient'
import type { ApiResponse } from '../../../api/types'

export type UserProfile = {
  id: number
  email: string
  name: string
  emailNotificationEnabled: boolean
}

export type UpdateUserProfileRequest = {
  name: string
  emailNotificationEnabled: boolean
}

export async function getMyProfile() {
  const { data } = await httpClient.get<ApiResponse<UserProfile>>('/v1/users/me')
  return data.result
}

export async function updateMyProfile(request: UpdateUserProfileRequest) {
  const { data } = await httpClient.patch<ApiResponse<UserProfile>>('/v1/users/me', request)
  return data.result
}

export async function withdrawAccount(password: string) {
  // Never resubmit this password with another tab's refresh cookie.
  const options = { skipAuthRefresh: true } as const
  const { data } = await httpClient.post<ApiResponse<null>>(
    '/v1/users/me/withdrawal',
    { password, confirmed: true },
    options,
  )
  if (data?.isSuccess !== true || data.code !== 'COMMON2001')
    throw new Error('Withdrawal unconfirmed')
  return data.result
}
