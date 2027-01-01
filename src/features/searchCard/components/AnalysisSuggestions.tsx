import { Check, RefreshCw } from 'lucide-react'
import { useState } from 'react'

import type { SearchCardAnalysis } from '../api/searchCardApi'
import {
  formatAnalysisFeatures,
  isManualAnalysis,
  isTextAnalysis,
} from '../model/searchCardAnalysis'
import { categoryOptions, parseColors } from '../model/searchCardDraft'
import type { SearchFieldsProps } from './SearchCardFields'
import '../../../styles/analysis-suggestions.css'

type Props = SearchFieldsProps & {
  analysis: SearchCardAnalysis
  material: string
  onMaterialChange: (value: string) => void
  disabled?: boolean
  onRefresh?: () => void
  isRefreshing?: boolean
}

type Field = 'category' | 'itemName' | 'colors' | 'brand' | 'material' | 'featureDescription'
type Applied = { previous: string; value: string }
type Proposal = { field: Field; label: string; options: string[] }

function categoryOption(value: string) {
  return categoryOptions.find(
    (option) => option.value === value.toUpperCase() || option.label === value,
  )
}

function display(field: Field, value: string) {
  return field === 'category' ? (categoryOption(value)?.label ?? value) : value
}

export function AnalysisSuggestions({
  draft,
  analysis,
  material,
  updateDraft,
  onMaterialChange,
  disabled,
  onRefresh,
  isRefreshing,
}: Props) {
  // The parent keys this panel by analysisId. Echoed request values should not
  // turn into new suggestions when the user starts editing the form.
  const [submitted] = useState(() => ({
    category: draft.category,
    itemName: draft.itemName.trim(),
    colors: parseColors(draft.colors).join(', '),
    brand: draft.brand.trim(),
    featureDescription: draft.featureDescription.trim(),
  }))
  const [applied, setApplied] = useState<Partial<Record<Field, Applied>>>({})
  if (isManualAnalysis(analysis)) return null

  const category = categoryOption(analysis.category.trim())
  const colors = [...new Set(parseColors(analysis.colors.join(',')))]
  const features = formatAnalysisFeatures(analysis).trim()
  const proposals: Proposal[] = [
    { field: 'category', label: '카테고리', options: category ? [category.value] : [] },
    { field: 'itemName', label: '물품명', options: [analysis.itemName.trim()] },
    {
      field: 'colors',
      label: '대표 색상',
      options:
        colors.length <= 10 && colors.every((color) => color.length <= 50)
          ? [colors.join(', ')]
          : [],
    },
    { field: 'brand', label: '브랜드', options: [analysis.brand?.trim() ?? ''] },
    {
      field: 'material',
      label: '재질',
      options: [...new Set(analysis.materials.map((value) => value.trim()))],
    },
    { field: 'featureDescription', label: '특징', options: [features] },
  ]

  function change(field: Field, value: string, history?: Applied) {
    if (field === 'material') onMaterialChange(value)
    else if (field === 'category') updateDraft(field, categoryOption(value)?.value ?? '')
    else updateDraft(field, value)
    setApplied((current) => ({ ...current, [field]: history }))
  }

  const rows = proposals
    .map(({ field, label, options }) => {
      const raw = field === 'material' ? material : draft[field]
      const current = field === 'colors' ? parseColors(raw).join(', ') : raw.trim()
      // Undo belongs only to the value the user explicitly applied. Any later edit wins.
      const history = applied[field]?.value === raw ? applied[field] : undefined
      const choices = options.filter(
        (value) =>
          value &&
          value !== current &&
          (field === 'material' || value !== submitted[field]) &&
          (field === 'colors' || value.length <= (field === 'featureDescription' ? 2000 : 100)),
      )
      if (!choices.length && !history) return null

      const original = history?.previous ?? raw
      return (
        <li key={field} className="analysis-proposal">
          <div>
            <strong>{label}</strong>
            <p>내 입력 · {display(field, original).trim() || '미입력'}</p>
            {history && (
              <p className="is-applied">
                <Check aria-hidden="true" size={14} />
                반영 · {display(field, raw)}
              </p>
            )}
            {field !== 'material' && choices.length > 0 && (
              <p className="is-proposed">제안 · {display(field, choices[0])}</p>
            )}
          </div>
          <div className="analysis-choices">
            {choices.map((value) => (
              <button
                key={value}
                type="button"
                aria-label={field === 'material' ? value : label + ' 적용'}
                disabled={disabled || isRefreshing}
                onClick={() => change(field, value, { previous: original, value })}
              >
                {field === 'material' ? '+ ' + value : '적용'}
              </button>
            ))}
            {history && (
              <button
                type="button"
                aria-label={label + ' 되돌리기'}
                disabled={disabled || isRefreshing}
                onClick={() => change(field, history.previous)}
              >
                되돌리기
              </button>
            )}
          </div>
        </li>
      )
    })
    .filter(Boolean)

  return (
    <section className="search-analysis-section analysis-suggestions" aria-label="분석 제안">
      {rows.length ? (
        <>
          <h2>{isTextAnalysis(analysis) ? '입력한 글에서 찾은 제안' : 'AI 제안'}</h2>
          <ul>{rows}</ul>
        </>
      ) : (
        <p className="analysis-no-changes">입력한 내용과 다른 제안이 없어요.</p>
      )}
      <details>
        <summary>원래 분석 결과 보기</summary>
        <div className="search-analysis-heading">
          <h2>{isTextAnalysis(analysis) ? '입력한 글 분석' : '분석 결과'}</h2>
          {onRefresh && (
            <button
              type="button"
              disabled={disabled || isRefreshing}
              onClick={onRefresh}
              aria-label="최신 분석 결과 불러오기"
            >
              <RefreshCw size={16} aria-hidden="true" />
              {isRefreshing ? '불러오는 중…' : '새로고침'}
            </button>
          )}
        </div>
        <dl aria-live="polite">
          <div>
            <dt>카테고리</dt>
            <dd>{category?.label ?? analysis.category}</dd>
          </div>
          <div>
            <dt>물품명</dt>
            <dd>{analysis.itemName}</dd>
          </div>
          <div>
            <dt>색상</dt>
            <dd>{analysis.colors.join(' · ') || '정보 없음'}</dd>
          </div>
          <div>
            <dt>브랜드</dt>
            <dd>{analysis.brand || '정보 없음'}</dd>
          </div>
          <div>
            <dt>제안 재질</dt>
            <dd>{analysis.materials.join(' · ') || '정보 없음'}</dd>
          </div>
          <div>
            <dt>특징</dt>
            <dd>{features || '입력된 특징 없음'}</dd>
          </div>
          {analysis.ocrText && (
            <div>
              <dt>인식한 글자</dt>
              <dd>{analysis.ocrText}</dd>
            </div>
          )}
        </dl>
      </details>
    </section>
  )
}
