import type { MatchingStatus } from '../../searchCard/api/searchCardApi'
import { getMatchingNotice } from '../model/matchingStatus'

export function MatchingNotice({ status }: { status?: MatchingStatus }) {
  const notice = getMatchingNotice(status)
  if (!notice) return null
  return (
    <div role="status" className="matching-notice">
      <strong>{notice.title}</strong>
      {status !== 'COMPLETED' && <p>{notice.description}</p>}
    </div>
  )
}
