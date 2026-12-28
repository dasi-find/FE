import { CheckCircle2, ChevronDown, CircleAlert, CircleHelp } from 'lucide-react'

import type { CandidateDetail } from '../api/candidateApi'

const groups = [
  { type: 'MATCH', label: '비슷한 점', icon: CheckCircle2 },
  { type: 'CONFLICT', label: '다른 점', icon: CircleAlert },
  { type: 'MISSING', label: '확인하기 어려운 점', icon: CircleHelp },
] as const

export function CandidateEvidencePanel({ candidate }: { candidate: CandidateDetail }) {
  const { scores, evidenceDetails, evidenceCoverage, reasons } = candidate
  const rows = getScoreRows(scores)
  const available = rows.filter(([, value]) => value != null).length
  const missing = rows.filter(([, value]) => value == null).map(([label]) => label)
  const hasEvidence = Boolean(evidenceDetails?.length)
  const grouped = groups.map((group) => {
    const messages = (evidenceDetails ?? [])
      .filter((detail) => detail.type === group.type)
      .map((detail) => detail.message)
    if (group.type === 'MISSING' && !messages.length && available && missing.length) {
      messages.push(`${missing.join(' · ')} 항목은 이번 비교에서 빠졌어요.`)
    }
    return { ...group, messages }
  })

  return (
    <section className="candidate-detail-section">
      <h2>AI 추천 근거</h2>
      <div className="candidate-detail-group candidate-evidence">
        <div className="candidate-coverage">
          <strong>
            {rows.length}개 중 {available}개 항목 비교
          </strong>
          {evidenceCoverage != null && (
            <span>근거 충족도 {Math.round(evidenceCoverage * 100)}%</span>
          )}
        </div>
        {!hasEvidence &&
          (reasons.length > 0 ? (
            <ol className="candidate-reason-list">
              {reasons.map((reason, index) => (
                <li key={index}>{reason}</li>
              ))}
            </ol>
          ) : (
            <p className="candidate-evidence-empty">
              {available
                ? '세부 추천 근거가 제공되지 않았어요.'
                : '아직 비교할 수 있는 항목이 없어요.'}
            </p>
          ))}
        {grouped.map(
          ({ type, label, icon: Icon, messages }) =>
            messages.length > 0 && (
              <section className="candidate-evidence-group" data-type={type} key={type}>
                <h3>
                  <Icon aria-hidden="true" size={17} />
                  {label}
                </h3>
                <ul>
                  {messages.map((message, index) => (
                    <li key={index}>{message}</li>
                  ))}
                </ul>
              </section>
            ),
        )}
        <details className="candidate-score-details">
          <summary>
            항목별 비교 점수 <ChevronDown aria-hidden="true" size={18} />
          </summary>
          {evidenceCoverage != null && candidate.scorePolicyVersion === 'ranking-text-v1' && (
            <p>
              근거 충족도는 전체 항목 중 실제로 비교한 항목의 비율이에요. 정보가 없는 항목은 점수
              계산에서 빠져요.
            </p>
          )}
          <div className="candidate-score-list">
            {rows.map(([label, score]) => (
              <ScoreBar key={label} label={label} score={score} />
            ))}
          </div>
        </details>
      </div>
    </section>
  )
}

function getScoreRows(scores: CandidateDetail['scores']): [string, number | null][] {
  if ('dateScore' in scores) {
    const points = (value: number | null) => (value == null ? null : value * 100)
    return [
      ['이미지', points(scores.imageScore)],
      ['특징 설명', points(scores.textScore)],
      ['이미지와 설명', points(scores.imageTextScore)],
      ['색상·속성', points(scores.attributeScore)],
      ['분실·습득 시점', points(scores.dateScore)],
      ['위치', points(scores.locationScore)],
    ]
  }
  return [
    ['이미지', scores.imageScore],
    ['특징 설명', scores.textScore],
    ['색상·속성', scores.attributeScore],
    ['분실·습득 시점', scores.timeScore],
    ['보관기관 근접도', scores.stationProximityScore],
  ]
}

function ScoreBar({ label, score }: { label: string; score: number | null }) {
  return (
    <div className="candidate-score-bar">
      <span>{label}</span>
      <strong>{score == null ? '정보 없음' : `${Math.round(score)}점`}</strong>
      {score != null && <progress aria-hidden="true" max={100} value={score} />}
    </div>
  )
}
