import type { SearchCardAnalysis } from '../api/searchCardApi'

type AnalysisSummary = Pick<SearchCardAnalysis, 'modelVersion' | 'features'>

export function isTextAnalysis(analysis: AnalysisSummary) {
  return analysis.modelVersion === 'text-rules-v1'
}

export function formatAnalysisFeatures(analysis: AnalysisSummary) {
  // The text analyzer splits long descriptions only to satisfy the per-field length limit.
  return analysis.features.join(isTextAnalysis(analysis) ? '' : ' · ')
}
