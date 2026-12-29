import { clearAuthSession, getCurrentUser } from './authSessionStore'

function openChannel() {
  try {
    return new BroadcastChannel('refind.account-withdrawn')
  } catch {
    // Some browsers disable cross-tab messaging. The server still revokes all sessions.
    return null
  }
}

export function listenForWithdrawal() {
  const channel = openChannel()
  if (!channel) return
  channel.onmessage = ({ data }) => {
    const user = getCurrentUser()
    if (user && user.id === data) clearAuthSession()
  }
  return () => channel.close()
}

export function announceWithdrawal(userId: number) {
  const channel = openChannel()
  if (!channel) return
  channel.postMessage(userId)
  channel.close()
}
