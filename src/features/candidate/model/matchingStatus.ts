import type { MatchingStatus } from '../../searchCard/api/searchCardApi'

export function needsMatchingCheck(status?: MatchingStatus) {
  return status === 'QUEUED' || status === 'RUNNING' || status === 'FAILED'
}

export function getMatchingNotice(status?: MatchingStatus, candidateCount?: number) {
  switch (status) {
    case 'QUEUED':
      return {
        label: '비교 대기 중',
        title: '습득물 비교를 기다리고 있어요.',
        description: '차례가 되면 자동으로 비교를 시작해요.',
      }
    case 'RUNNING':
      return {
        label: '비교 중',
        title: '경찰 습득물과 비교하고 있어요.',
        description: '비교가 끝나면 후보 목록에서 결과를 확인할 수 있어요.',
      }
    case 'FAILED':
      return {
        label: '비교 실패',
        title: '습득물 비교에 실패했어요.',
        description: '수색카드는 저장돼 있어요. 잠시 후 자동으로 다시 비교해요.',
      }
    case 'NO_CANDIDATES':
      return {
        label: '비교 완료 · 후보 없음',
        title: '비교를 마쳤지만 아직 추천 후보가 없어요.',
        description: '새로 등록되는 습득물과 계속 비교할게요.',
      }
    case 'COMPLETED':
      return {
        label: '비교 완료',
        title: '습득물 비교를 마쳤어요.',
        description: candidateCount
          ? '등록한 물건과 비슷한 경찰 습득물 후보가 있어요.'
          : '후보 목록에서 비교 결과를 확인할 수 있어요.',
      }
    case 'UNKNOWN':
      return {
        label: '비교 상태 미확인',
        title: '최근 비교 상태를 확인할 수 없어요.',
        description: '수색카드는 저장돼 있어요. 새로운 후보는 후보 목록에서 확인할 수 있어요.',
      }
  }
}
