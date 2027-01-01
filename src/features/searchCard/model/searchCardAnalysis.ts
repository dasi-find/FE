import type { SearchCardAnalysis } from '../api/searchCardApi'

type AnalysisSummary = Pick<SearchCardAnalysis, 'modelVersion' | 'features'>

export function assertPhotoConsentSupport(
  analysis: SearchCardAnalysis,
  imageCount: number,
  consent: boolean,
) {
  // Older servers may silently ignore a refusal and include attachments in ranking.
  if (imageCount > 0 && !consent && analysis.photoAnalysisConsentSupported !== true) {
    throw new Error(
      '사진 분석 설정을 저장할 수 없어요. 사진을 빼고 저장하거나 잠시 후 다시 시도해 주세요.',
    )
  }
}

export function isTextAnalysis(analysis: AnalysisSummary) {
  return analysis.modelVersion === 'text-rules-v1'
}

export function isManualAnalysis(analysis: AnalysisSummary) {
  return analysis.modelVersion === 'manual-v1'
}

export function formatAnalysisFeatures(analysis: AnalysisSummary) {
  // Both formats split long descriptions only to satisfy the per-field length limit.
  return analysis.features.join(isTextAnalysis(analysis) || isManualAnalysis(analysis) ? '' : ' · ')
}
