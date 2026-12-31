import type { SearchCardAnalysis } from '../api/searchCardApi'

type AnalysisSummary = Pick<SearchCardAnalysis, 'modelVersion' | 'features'>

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
