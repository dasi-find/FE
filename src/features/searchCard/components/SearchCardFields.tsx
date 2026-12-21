import { Backpack, Check, Ellipsis, Smartphone, Wallet } from 'lucide-react'
import { useId, type ReactNode } from 'react'

import { categoryOptions, type SearchCardDraft } from '../model/searchCardDraft'
import { KakaoPlacePicker } from './KakaoPlacePicker'

export type SearchFieldsProps = {
  draft: SearchCardDraft
  errors: Record<string, string>
  updateDraft: <Key extends keyof SearchCardDraft>(key: Key, value: SearchCardDraft[Key]) => void
}

const categoryIcons = { WALLET: Wallet, BAG: Backpack, ELECTRONICS: Smartphone, ETC: Ellipsis }

export function BasicFields({ draft, errors, updateDraft }: SearchFieldsProps) {
  return (
    <>
      <fieldset className="search-fieldset">
        <legend>카테고리</legend>
        <div className="search-chips">
          {categoryOptions.map(({ value, label }) => {
            const Icon = categoryIcons[value]
            const selected = draft.category === value
            return (
              <button
                key={value}
                type="button"
                aria-pressed={selected}
                onClick={() => updateDraft('category', value)}
              >
                <Icon size={25} strokeWidth={1.8} aria-hidden="true" />
                {label}
                {selected && (
                  <Check
                    className="search-chip-check"
                    size={16}
                    strokeWidth={3}
                    aria-hidden="true"
                  />
                )}
              </button>
            )
          })}
        </div>
        <FieldError message={errors.category} />
      </fieldset>
      <SearchInput
        label="물품명"
        value={draft.itemName}
        error={errors.itemName}
        maxLength={100}
        placeholder="예) 남색 카드지갑"
        onChange={(value) => updateDraft('itemName', value)}
      />
      <SearchInput
        label="대표 색상"
        value={draft.colors}
        error={errors.colors}
        hint="여러 색상은 쉼표로 구분해 주세요."
        placeholder="예) 남색, 검정"
        onChange={(value) => updateDraft('colors', value)}
      />
      <SearchInput
        label="브랜드 (선택)"
        value={draft.brand}
        error={errors.brand}
        maxLength={100}
        placeholder="브랜드 이름"
        onChange={(value) => updateDraft('brand', value)}
      />
    </>
  )
}

export function FeatureField({
  draft,
  errors,
  updateDraft,
  optional,
}: SearchFieldsProps & { optional?: boolean }) {
  return (
    <label className="search-field">
      <span>기억나는 특징{optional && ' (선택)'}</span>
      <textarea
        aria-label={optional ? '기억나는 특징 (선택)' : '기억나는 특징'}
        value={draft.featureDescription}
        maxLength={2000}
        aria-invalid={Boolean(errors.featureDescription)}
        placeholder="예) 앞면에 은색 로고가 있고 오른쪽 아래에 긁힌 자국이 있어요."
        onChange={(event) => updateDraft('featureDescription', event.target.value)}
      />
      <small>{draft.featureDescription.length.toLocaleString()} / 2,000자</small>
      <FieldError message={errors.featureDescription} />
    </label>
  )
}

const timeChoices = [
  ['exact', '정확한 시간', '정확히'],
  ['approximate', '대략적인 시간', '대략'],
  ['unknown', '잘 모르겠어요', '모르겠어요'],
] as const

export function DateTimeFields({ draft, errors, updateDraft }: SearchFieldsProps) {
  const today = new Date()
  today.setMinutes(today.getMinutes() - today.getTimezoneOffset())
  return (
    <>
      <SearchInput
        type="date"
        label="날짜"
        value={draft.lostDate}
        error={errors.lostDate}
        max={today.toISOString().slice(0, 10)}
        onChange={(value) => updateDraft('lostDate', value)}
      />
      <fieldset className="search-fieldset">
        <legend>시간</legend>
        <div className="search-segments search-time-choices">
          <span
            aria-hidden="true"
            style={{
              transform: `translateX(${timeChoices.findIndex(([mode]) => mode === draft.timeMode) * 100}%)`,
            }}
          />
          {timeChoices.map(([value, label, shortLabel]) => (
            <button
              key={value}
              type="button"
              aria-label={label}
              aria-pressed={draft.timeMode === value}
              className={draft.timeMode === value ? 'is-selected' : ''}
              onClick={() => updateDraft('timeMode', value)}
            >
              {shortLabel}
            </button>
          ))}
        </div>
      </fieldset>
      {draft.timeMode === 'exact' && (
        <SearchInput
          type="time"
          label="분실 시간"
          value={draft.exactTime}
          error={errors.exactTime}
          onChange={(value) => updateDraft('exactTime', value)}
        />
      )}
      {draft.timeMode === 'approximate' && (
        <div className="search-time-range">
          <SearchInput
            type="time"
            label="시작 시간"
            value={draft.startTime}
            onChange={(value) => updateDraft('startTime', value)}
          />
          <SearchInput
            type="time"
            label="종료 시간"
            value={draft.endTime}
            onChange={(value) => updateDraft('endTime', value)}
          />
          <FieldError message={errors.startTime} />
        </div>
      )}
    </>
  )
}

export function PlaceFields({ draft, errors, updateDraft }: SearchFieldsProps) {
  const resetCoordinates = () => {
    updateDraft('latitude', null)
    updateDraft('longitude', null)
  }
  return (
    <>
      <SearchInput
        label="장소명"
        value={draft.placeName}
        error={errors.placeName}
        maxLength={100}
        placeholder="예) 판교역"
        onChange={(value) => {
          updateDraft('placeName', value)
          resetCoordinates()
        }}
      />
      <KakaoPlacePicker
        query={draft.placeName}
        latitude={draft.latitude}
        longitude={draft.longitude}
        onSelect={(place) => {
          updateDraft('placeName', place.placeName)
          updateDraft('address', place.address)
          updateDraft('latitude', place.latitude)
          updateDraft('longitude', place.longitude)
        }}
      />
      <FieldError message={errors.location} />
      <SearchInput
        label="주소"
        value={draft.address}
        error={errors.address}
        maxLength={255}
        placeholder="장소를 선택하면 자동으로 입력돼요"
        onChange={(value) => {
          updateDraft('address', value)
          resetCoordinates()
        }}
      />
      <label className="search-field">
        <span>상황 설명 (선택)</span>
        <textarea
          aria-label="상황 설명 (선택)"
          value={draft.situation}
          maxLength={1000}
          aria-invalid={Boolean(errors.situation)}
          placeholder="마지막으로 물건을 확인한 순간이나 이동 경로를 적어 주세요."
          onChange={(event) => updateDraft('situation', event.target.value)}
        />
        <FieldError message={errors.situation} />
      </label>
    </>
  )
}

export function SearchSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="search-form-section">
      <h2>{title}</h2>
      <div className="search-form">{children}</div>
    </section>
  )
}

export function SearchInput({
  label,
  value,
  onChange,
  type = 'text',
  placeholder,
  error,
  hint,
  max,
  maxLength,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  type?: string
  placeholder?: string
  error?: string
  hint?: string
  max?: string
  maxLength?: number
}) {
  const id = useId()
  return (
    <label className="search-field">
      <span>{label}</span>
      <input
        type={type}
        value={value}
        placeholder={placeholder}
        max={max}
        maxLength={maxLength}
        aria-label={label}
        aria-invalid={Boolean(error)}
        aria-describedby={error || hint ? id : undefined}
        onChange={(event) => onChange(event.target.value)}
      />
      {error ? <FieldError id={id} message={error} /> : hint && <small id={id}>{hint}</small>}
    </label>
  )
}

export function FieldError({ message, id }: { message?: string; id?: string }) {
  return message ? (
    <small className="search-field-error" id={id} role="alert">
      {message}
    </small>
  ) : null
}
