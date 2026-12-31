import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'

import { getCandidateContext } from '../api/candidateApi'
import { clearUnavailableCandidate } from '../api/candidateCache'
import { isCandidateUnavailable } from '../model/candidateAccess'
import { CandidateState } from './CandidatePresentation'

type Props = {
  candidateId: number
  status?: number | null
  cachedCardId?: number
  onReopen: () => void
  reopening: boolean
}

export function UnavailableCandidate({
  candidateId,
  status,
  cachedCardId,
  onReopen,
  reopening,
}: Props) {
  const client = useQueryClient()
  const valid = Number.isSafeInteger(candidateId)
  const check = valid && (status === 404 || status === 410)
  const context = useQuery({
    queryKey: ['candidate-context', candidateId],
    queryFn: () => getCandidateContext(candidateId),
    enabled: check,
    retry: false,
    gcTime: 0,
    refetchOnMount: 'always',
  })
  // A route parameter, old detail or referrer is never proof of ownership.
  const current = check && context.isSuccess && context.isFetchedAfterMount ? context.data : null
  const cardId = current?.searchCardId
  useEffect(() => {
    if (valid) clearUnavailableCandidate(client, cardId ?? cachedCardId, candidateId)
  }, [client, valid, cardId, cachedCardId, candidateId])

  if (check && (context.isPending || !context.isFetchedAfterMount)) {
    return (
      <div className="candidate-detail-loading" aria-label="후보 상태 확인 중" aria-busy="true" />
    )
  }
  if (check && context.isError && !isCandidateUnavailable(context.error)) {
    return (
      <CandidateState
        title="후보 상태를 확인하지 못했어요."
        description="잠시 후 다시 시도해 주세요."
        actionLabel="다시 시도"
        onAction={() => context.refetch()}
        disabled={context.isFetching}
      />
    )
  }
  if (current?.status === 'AVAILABLE') {
    return (
      <CandidateState
        title="후보 정보가 갱신됐어요."
        description="이제 최신 정보를 확인할 수 있어요."
        actionLabel="후보 다시 보기"
        onAction={onReopen}
        disabled={reopening}
      />
    )
  }
  if (
    cardId &&
    Number.isSafeInteger(cardId) &&
    cardId > 0 &&
    (current.status === 'CUSTODY_ENDED' || current.status === 'OUTDATED')
  ) {
    const ended = current.status === 'CUSTODY_ENDED'
    return (
      <CandidateState
        title={ended ? '보관이 종료된 습득물이에요.' : '후보 정보가 변경됐어요.'}
        description={
          ended
            ? '이 수색카드에서 다른 습득물 후보를 확인해 보세요.'
            : '수색카드나 습득물 정보가 달라져 이전 비교 결과는 표시하지 않아요.'
        }
        actionLabel="최신 후보 보기"
        actionTo={'/search-cards/' + cardId + '/candidates'}
      />
    )
  }
  return (
    <CandidateState
      title={valid ? '이 후보를 열 수 없어요.' : '잘못된 후보 링크예요.'}
      description={
        valid
          ? '후보가 삭제됐거나 현재 계정으로 확인할 수 없어요.'
          : '내 수색카드에서 후보를 다시 선택해 주세요.'
      }
      actionLabel="내 수색카드 보기"
      actionTo="/search-cards"
    />
  )
}
