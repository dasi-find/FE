import { ApiError } from '../../../api/apiError'

export function parseCandidateRouteId(value: string | undefined) {
  if (!value || !/^[1-9]\d*$/.test(value)) return NaN
  const id = Number(value)
  return Number.isSafeInteger(id) ? id : NaN
}

export function isCandidateUnavailable(error: unknown): error is ApiError {
  return error instanceof ApiError && [403, 404, 410].includes(error.status ?? 0)
}
