import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Bell, ChevronRight, LockKeyhole, Pencil } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'

import { clearAccessToken } from '../api/accessTokenStore'
import { logout } from '../features/auth/api/authApi'
import { nameSchema } from '../features/auth/model/authSchemas'
import { getCurrentUser, updateCurrentUser } from '../features/auth/model/authSessionStore'
import { HomeBottomNavigation } from '../features/home/components/HomeBottomNavigation'
import {
  getMyProfile,
  updateMyProfile,
  type UpdateUserProfileRequest,
  type UserProfile,
} from '../features/user/api/userApi'
import { WithdrawalDialog } from '../features/user/components/WithdrawalDialog'

const profileQueryKey = ['my-profile'] as const

export function ProfilePage() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [withdrawing, setWithdrawing] = useState(false)
  const profileQuery = useQuery({ queryKey: profileQueryKey, queryFn: getMyProfile })
  const logoutMutation = useMutation({
    mutationFn: logout,
    onSuccess: () => {
      clearAccessToken()
      queryClient.clear()
      navigate('/login', { replace: true, viewTransition: true })
    },
  })

  return (
    <main className="profile-shell">
      <section className="profile-screen">
        <header className="profile-header">
          <h1>내 정보</h1>
        </header>

        <div className="profile-content">
          {profileQuery.isPending && (
            <div className="profile-loading" aria-label="내 정보를 불러오는 중" aria-busy="true">
              <span />
              <span />
              <span />
            </div>
          )}

          {profileQuery.isError && (
            <div className="profile-state" role="alert">
              <strong>내 정보를 불러오지 못했어요.</strong>
              <p>잠시 후 다시 시도해 주세요.</p>
              <button
                type="button"
                onClick={() => profileQuery.refetch()}
                disabled={profileQuery.isFetching}
              >
                {profileQuery.isFetching ? '불러오는 중...' : '다시 시도'}
              </button>
            </div>
          )}

          {profileQuery.data && (
            <>
              <ProfileForm profile={profileQuery.data} />
              {logoutMutation.isError && (
                <p className="profile-logout-error" role="alert">
                  로그아웃하지 못했어요. 잠시 후 다시 시도해 주세요.
                </p>
              )}
              <button
                className="profile-logout"
                type="button"
                disabled={logoutMutation.isPending}
                onClick={() => logoutMutation.mutate()}
              >
                {logoutMutation.isPending ? '로그아웃 중...' : '로그아웃'}
              </button>
            </>
          )}
          <Link
            className="profile-group profile-row profile-guide"
            viewTransition
            to="/guide"
            state={{ from: '/profile' }}
          >
            <span>서비스 이용 안내</span>
            <ChevronRight size={18} aria-hidden="true" />
          </Link>
          {profileQuery.data && (
            <button
              className="profile-withdraw"
              type="button"
              disabled={logoutMutation.isPending}
              onClick={() => setWithdrawing(true)}
              aria-haspopup="dialog"
            >
              회원 탈퇴
            </button>
          )}
          {withdrawing && profileQuery.data && (
            <WithdrawalDialog
              key={profileQuery.data.id}
              userId={profileQuery.data.id}
              dismiss={() => setWithdrawing(false)}
            />
          )}
        </div>
        <HomeBottomNavigation active="profile" />
      </section>
    </main>
  )
}

function ProfileForm({ profile }: { profile: UserProfile }) {
  const queryClient = useQueryClient()
  const [name, setName] = useState(profile.name)
  const [emailNotificationEnabled, setEmailNotificationEnabled] = useState(
    profile.emailNotificationEnabled,
  )
  const [nameError, setNameError] = useState('')
  const updateMutation = useMutation({
    mutationFn: (request: UpdateUserProfileRequest) => updateMyProfile(request),
    onSuccess: (updatedProfile) => {
      if (getCurrentUser()?.id !== updatedProfile.id) return
      queryClient.setQueryData(profileQueryKey, updatedProfile)
      updateCurrentUser({
        id: updatedProfile.id,
        email: updatedProfile.email,
        name: updatedProfile.name,
      })
    },
  })

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    const result = nameSchema.safeParse(name)
    if (!result.success) {
      setNameError(result.error.issues[0].message)
      return
    }

    setNameError('')
    updateMutation.mutate({ name: result.data, emailNotificationEnabled })
  }

  return (
    <form className="profile-form" onSubmit={submit}>
      <div className="profile-identity">
        <span aria-hidden="true">{Array.from(profile.name)[0]}</span>
        <strong>{profile.name}</strong>
      </div>

      <div className="profile-group">
        <label className="profile-row">
          <span>이름</span>
          <input
            type="text"
            autoComplete="nickname"
            placeholder="실명 또는 닉네임"
            value={name}
            aria-invalid={Boolean(nameError)}
            aria-describedby={nameError ? 'profile-name-error' : undefined}
            onChange={(event) => {
              setName(event.target.value)
              setNameError('')
              updateMutation.reset()
            }}
          />
          <Pencil size={16} aria-hidden="true" />
        </label>
        {nameError && (
          <small id="profile-name-error" className="profile-field-error" role="alert">
            {nameError}
          </small>
        )}

        <label className="profile-row">
          <span>이메일</span>
          <input type="email" value={profile.email} readOnly />
          <LockKeyhole size={16} aria-hidden="true" />
        </label>
      </div>

      <label className="profile-group profile-toggle" id="notification-settings">
        <Bell size={21} aria-hidden="true" />
        <span>
          <strong>이메일 알림</strong>
          <small>새 후보 소식을 이메일로 받아요.</small>
        </span>
        <input
          type="checkbox"
          checked={emailNotificationEnabled}
          onChange={(event) => {
            setEmailNotificationEnabled(event.target.checked)
            updateMutation.reset()
          }}
        />
      </label>

      {updateMutation.isError && (
        <p className="profile-submit-message is-error" role="alert">
          정보를 저장하지 못했어요. 다시 시도해 주세요.
        </p>
      )}
      {updateMutation.isSuccess && (
        <p className="profile-submit-message" role="status">
          내 정보를 저장했어요.
        </p>
      )}

      <button className="profile-submit" type="submit" disabled={updateMutation.isPending}>
        {updateMutation.isPending ? '저장 중...' : '변경사항 저장'}
      </button>
    </form>
  )
}
