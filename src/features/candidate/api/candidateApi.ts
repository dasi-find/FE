import { httpClient } from '../../../api/httpClient'
import type { ApiResponse, PageResult } from '../../../api/types'
import type { MatchingStatus } from '../../searchCard/api/searchCardApi'

export type CandidateFeedback = 'VERY_SIMILAR' | 'UNSURE' | 'NOT_MINE' | null

type CandidateAssessment = {
  evidenceCoverage?: number
  scorePolicyVersion?: string
  reasons: string[]
}

export type CandidateEvidence = {
  type: 'MATCH' | 'CONFLICT' | 'MISSING'
  element: 'IMAGE' | 'TEXT' | 'IMAGE_TEXT' | 'ATTRIBUTE' | 'DATE' | 'LOCATION'
  message: string
}

export type CandidateSummary = CandidateAssessment & {
  candidateId: number
  rank: number | null
  itemName: string
  color: string | null
  foundDate: string | null
  storagePlace: string | null
  imageUrl: string | null
  totalScore: number
  isNew: boolean
  feedback: CandidateFeedback
}

// Current responses contain 0–1 component scores. Legacy responses use points out of 100.
type CandidateScores = {
  imageScore: number | null
  textScore: number | null
  attributeScore: number | null
} & (
  | {
      imageTextScore: number | null
      dateScore: number | null
      locationScore: number | null
    }
  | {
      timeScore: number | null
      stationProximityScore: number | null
    }
)

export type CandidateDetail = CandidateAssessment & {
  candidateId: number
  searchCardId: number
  totalScore: number | null
  rank: number | null
  feedback: CandidateFeedback
  isExcluded: boolean
  policeItem: {
    foundPlace?: string | null
    description?: string | null
    itemName: string
    category: string | null
    color: string | null
    foundDate: string | null
    storagePlace: string | null
    policeManagementNo: string
    imageUrl: string | null
    originalUrl: string | null
  }
  scores: CandidateScores
  evidenceDetails?: CandidateEvidence[]
}

export type CandidateViewResult = {
  candidateId: number
  viewedAt: string
}

export type CandidateFeedbackValue = Exclude<CandidateFeedback, null>

export type CandidateFeedbackResult = {
  candidateId: number
  feedback: CandidateFeedback
  isExcluded: boolean
  updatedAt?: string
}

export type CandidatePage = PageResult<CandidateSummary> & { matchingStatus?: MatchingStatus }

export async function getCandidates(searchCardId: number, page = 0, includeExcluded = false) {
  const { data } = await httpClient.get<ApiResponse<CandidatePage>>(
    `/v1/search-cards/${searchCardId}/candidates`,
    { params: { includeExcluded, page, size: 5 } },
  )
  return data.result
}

export type CandidateContext = {
  searchCardId: number
  status: 'AVAILABLE' | 'CUSTODY_ENDED' | 'OUTDATED'
}

export async function getCandidateContext(candidateId: number) {
  const { data } = await httpClient.get<ApiResponse<CandidateContext>>(
    '/v1/candidates/' + candidateId + '/context',
  )
  return data.result
}

export async function getCandidateDetail(candidateId: number) {
  const { data } = await httpClient.get<ApiResponse<CandidateDetail>>(
    `/v1/candidates/${candidateId}`,
  )
  return data.result
}

export async function markCandidateViewed(candidateId: number) {
  const { data } = await httpClient.post<ApiResponse<CandidateViewResult>>(
    `/v1/candidates/${candidateId}/view`,
    {},
  )
  return data.result
}

export async function submitCandidateFeedback(
  candidateId: number,
  feedback: CandidateFeedbackValue,
) {
  const { data } = await httpClient.put<ApiResponse<CandidateFeedbackResult>>(
    `/v1/candidates/${candidateId}/feedback`,
    { feedback },
  )
  return data.result
}

export async function clearCandidateFeedback(candidateId: number) {
  const { data } = await httpClient.delete<ApiResponse<CandidateFeedbackResult>>(
    `/v1/candidates/${candidateId}/feedback`,
  )
  return data.result
}
