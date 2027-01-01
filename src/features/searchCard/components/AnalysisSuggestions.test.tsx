import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it, vi } from 'vitest'

import type { SearchCardAnalysis } from '../api/searchCardApi'
import { initialSearchCardDraft, type SearchCardDraft } from '../model/searchCardDraft'
import { AnalysisSuggestions } from './AnalysisSuggestions'

const analysis: SearchCardAnalysis = {
  analysisId: 18,
  category: '가방',
  itemName: '크로스백',
  colors: [' 검정 ', '회색', '검정'],
  brand: 'Refind',
  materials: ['나일론'],
  ocrText: 'REFIND 23',
  features: ['은색 로고', '파란 리본'],
  modelVersion: 'test-model',
}

const initial: SearchCardDraft = {
  ...initialSearchCardDraft,
  category: 'WALLET',
  itemName: '카드지갑',
  colors: '남색，검정',
  featureDescription: '앞면에 은색 로고',
}

function Review({
  result = analysis,
  disabled = false,
  onRefresh,
}: {
  result?: SearchCardAnalysis
  disabled?: boolean
  onRefresh?: () => void
}) {
  const [draft, setDraft] = useState(initial)
  const [material, setMaterial] = useState('')
  return (
    <form>
      <AnalysisSuggestions
        draft={draft}
        material={material}
        errors={{}}
        analysis={result}
        disabled={disabled}
        onRefresh={onRefresh}
        updateDraft={(key, value) => setDraft((current) => ({ ...current, [key]: value }))}
        onMaterialChange={setMaterial}
      />
      <input
        aria-label="물품명"
        value={draft.itemName}
        onChange={(event) => setDraft({ ...draft, itemName: event.target.value })}
      />
      <output>{JSON.stringify({ ...draft, material })}</output>
    </form>
  )
}

const values = () => JSON.parse(screen.getByRole('status').textContent ?? '{}')
const button = (name: string) => screen.getByRole('button', { name })

describe('AnalysisSuggestions', () => {
  it('선택한 항목만 적용하고 되돌리면 구분자를 포함한 이전 입력을 그대로 복원한다', async () => {
    const user = userEvent.setup()
    render(<Review />)
    expect(values()).toMatchObject({ ...initial, material: '' })
    await user.click(button('카테고리 적용'))
    await user.click(button('물품명 적용'))
    await user.click(button('대표 색상 적용'))
    await user.click(button('브랜드 적용'))
    await user.click(button('나일론'))
    await user.click(button('특징 적용'))
    expect(values()).toMatchObject({
      category: 'BAG',
      itemName: '크로스백',
      colors: '검정, 회색',
      brand: 'Refind',
      material: '나일론',
      featureDescription: '은색 로고 · 파란 리본',
    })
    await user.click(button('대표 색상 되돌리기'))
    await user.click(button('재질 되돌리기'))
    expect(values()).toMatchObject({
      category: 'BAG',
      colors: initial.colors,
      material: '',
      itemName: '크로스백',
    })
    await user.click(screen.getByText('원래 분석 결과 보기'))
    expect(screen.getByText('REFIND 23')).toBeVisible()
  })

  it('적용 후 직접 바꾼 값을 새로고침으로 덮어쓰지 않고 다음 적용의 되돌리기에 사용한다', async () => {
    const user = userEvent.setup()
    const onRefresh = vi.fn()
    const { rerender } = render(<Review onRefresh={onRefresh} />)
    await user.click(button('물품명 적용'))
    fireEvent.change(screen.getByLabelText('물품명'), { target: { value: '작은 숄더백' } })
    expect(screen.queryByRole('button', { name: '물품명 되돌리기' })).not.toBeInTheDocument()
    await user.click(screen.getByText('원래 분석 결과 보기'))
    await user.click(button('최신 분석 결과 불러오기'))
    expect(onRefresh).toHaveBeenCalledOnce()
    rerender(<Review result={{ ...analysis, itemName: '새 가방' }} onRefresh={onRefresh} />)
    expect(values().itemName).toBe('작은 숄더백')
    await user.click(button('물품명 적용'))
    expect(values().itemName).toBe('새 가방')
    await user.click(button('물품명 되돌리기'))
    expect(values().itemName).toBe('작은 숄더백')
  })

  it('같은 텍스트와 색상 표기 차이, 지원하지 않는 카테고리와 너무 긴 특징은 적용을 제안하지 않는다', () => {
    const result = {
      ...analysis,
      modelVersion: 'text-rules-v1',
      category: '미상',
      itemName: initial.itemName,
      colors: ['남색', '검정'],
      materials: [],
      brand: null,
      features: ['앞면에 ', '은색 로고'],
      ocrText: null,
    }
    const { rerender } = render(<Review result={result} />)
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    expect(screen.getByText(/다른 제안이 없어요/)).toBeInTheDocument()
    rerender(
      <Review result={{ ...result, features: ['가'.repeat(2001)], colors: ['색'.repeat(51)] }} />,
    )
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
    rerender(<Review result={{ ...analysis, modelVersion: 'manual-v1' }} />)
    expect(screen.queryByText('원래 분석 결과 보기')).not.toBeInTheDocument()
  })

  it('입력을 그대로 돌려준 필드는 직접 수정해도 이전 값이 제안으로 나타나지 않는다', () => {
    const result = { ...analysis, itemName: initial.itemName }
    const { rerender } = render(<Review result={result} />)
    fireEvent.change(screen.getByLabelText('물품명'), { target: { value: '남색 카드지갑' } })
    expect(screen.queryByRole('button', { name: '물품명 적용' })).not.toBeInTheDocument()
    rerender(<Review result={{ ...result, itemName: '새 분석값' }} />)
    expect(button('물품명 적용')).toBeInTheDocument()
    expect(values().itemName).toBe('남색 카드지갑')
  })

  it('여러 재질을 다시 선택해도 직접 입력한 값까지 되돌리며 저장 중에는 제안 변경을 막는다', async () => {
    const user = userEvent.setup()
    const result = { ...analysis, materials: ['가죽', '금속', '금속'] }
    const { rerender } = render(<Review result={result} />)
    await user.click(button('가죽'))
    await user.click(button('금속'))
    expect(values().material).toBe('금속')
    await user.click(button('재질 되돌리기'))
    expect(values().material).toBe('')
    rerender(<Review result={result} disabled onRefresh={vi.fn()} />)
    await user.click(screen.getByText('원래 분석 결과 보기'))
    for (const item of screen.getAllByRole('button')) {
      expect(item).toBeDisabled()
      expect(item).toHaveAttribute('type', 'button')
    }
  })
})
