export function getAuthRedirectPath(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from
  // Keep the original query and fragment, but never follow an external URL.
  return typeof from === 'string' && /^\/(?![/\\])\S*$/.test(from) ? from : '/home'
}
