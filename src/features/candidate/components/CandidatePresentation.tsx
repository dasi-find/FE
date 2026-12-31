import { ChevronLeft, CircleAlert, ImageOff, Info, Search } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router-dom'

import { BackLink } from '../../../app/router/BackLink'

export function CandidateHeader({
  backTo,
  title,
  returnTo,
}: {
  backTo: string
  title: string
  returnTo?: string
}) {
  return (
    <header className="candidate-header">
      <BackLink
        to={backTo}
        state={returnTo ? { from: returnTo } : undefined}
        aria-label="이전 화면"
      >
        <ChevronLeft size={27} aria-hidden="true" />
      </BackLink>
      <strong>{title}</strong>
    </header>
  )
}

export function CandidateImage({
  imageUrl,
  itemName,
}: {
  imageUrl: string | null
  itemName: string
}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  return imageUrl && imageUrl !== failedUrl ? (
    <img
      className="candidate-item-image"
      src={imageUrl}
      alt={`${itemName} 습득물`}
      loading="lazy"
      onError={() => setFailedUrl(imageUrl)}
    />
  ) : (
    <span
      className="candidate-item-image is-empty"
      role="img"
      aria-label={imageUrl ? '사진을 불러오지 못했어요.' : '등록된 사진 없음'}
    >
      <ImageOff size={25} strokeWidth={1.7} aria-hidden="true" />
    </span>
  )
}

export function CandidateScore({ score }: { score: number | null }) {
  const scoreText = score == null ? '정보 없음' : `${Math.round(score)}점`
  return (
    <span className="candidate-points" aria-label={`적합도 ${scoreText}`}>
      적합도
      <strong>{scoreText}</strong>
    </span>
  )
}

export function CandidateScoreNotice() {
  return (
    <p className="candidate-score-notice">
      <Info size={16} aria-hidden="true" />
      적합도는 수색카드와 습득물이 얼마나 비슷한지 보여주는 참고 점수예요. 소유권은 보관기관에서
      최종 확인해요.
    </p>
  )
}

export function CandidateState({
  title,
  description,
  actionLabel,
  actionTo,
  onAction,
  disabled,
}: {
  title: string
  description: string
  actionLabel?: string
  actionTo?: string
  onAction?: () => void
  disabled?: boolean
}) {
  const Icon = onAction || actionTo ? CircleAlert : Search
  return (
    <div className="candidate-state" role={onAction || actionTo ? 'alert' : 'status'}>
      <Icon size={40} strokeWidth={1.7} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{description}</p>
      {actionLabel && actionTo && (
        <Link to={actionTo} replace viewTransition>
          {actionLabel}
        </Link>
      )}
      {actionLabel && onAction && (
        <button type="button" onClick={onAction} disabled={disabled}>
          {actionLabel}
        </button>
      )}
    </div>
  )
}
