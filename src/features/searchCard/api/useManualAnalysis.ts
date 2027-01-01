import { useRef } from 'react'

import { getCurrentUser } from '../../auth/model/authSessionStore'
import {
  requestManualSearchCardAnalysis,
  type SearchCardAnalysis,
  type SearchCardAnalysisRequest,
} from './searchCardApi'

// Manual reviews are persisted. Reuse the same record only while retrying an
// upload for unchanged text, and never after a possibly successful write.
export function useManualAnalysis() {
  const pending = useRef<{ key: string; result: SearchCardAnalysis } | null>(null)
  async function prepare(payload: SearchCardAnalysisRequest) {
    const key = JSON.stringify([getCurrentUser()?.id, payload])
    if (pending.current?.key === key) return pending.current.result
    const result = await requestManualSearchCardAnalysis(payload)
    if (result.photoAnalysisConsentSupported) pending.current = { key, result }
    return result
  }
  function submit() {
    pending.current = null
  }
  return { prepare, submit }
}
