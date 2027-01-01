import { useId } from 'react'

type Props = {
  checked: boolean
  onChange: (value: boolean) => void
  disabled?: boolean
}

export function PhotoConsent({ checked, onChange, disabled }: Props) {
  const description = useId()
  return (
    <div className="photo-consent">
      <label>
        <span>
          AI 사진 분석에 동의해요 <small>(선택)</small>
        </span>
        <input
          type="checkbox"
          aria-describedby={description}
          checked={checked}
          onChange={(event) => onChange(event.target.checked)}
          disabled={disabled}
        />
      </label>
      <p id={description}>
        {checked
          ? '물건의 특징을 분석하고 습득물과 비교할 때 첨부 사진을 AI에 전달할 수 있어요. 카드 수정에서 동의를 철회할 수 있어요.'
          : '동의하면 사진을 AI로 분석해 습득물과 비교할 수 있어요. 동의하지 않아도 사진은 카드에 저장되고, 입력한 글로 수색해요.'}
      </p>
    </div>
  )
}
