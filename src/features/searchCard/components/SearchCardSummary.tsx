import { ImageOff } from 'lucide-react'
import { useState } from 'react'

import type { SearchCardStatus } from '../api/searchCardApi'

const statusLabels: Record<SearchCardStatus, string> = {
  DRAFT: '작성 중',
  ANALYZING: '분석 중',
  ACTIVE: '수색 중',
  FOUND: '찾음',
  CLOSED: '종료',
  EXPIRED: '기간 만료',
}

export function SearchStatus({ status }: { status: SearchCardStatus }) {
  return (
    <span className="search-status" data-status={status}>
      {statusLabels[status]}
    </span>
  )
}

export function SearchPhoto({ src, alt }: { src?: string | null; alt: string }) {
  const [failed, setFailed] = useState<string>()
  return src && src !== failed ? (
    <img src={src} alt={alt} loading="lazy" onError={() => setFailed(src)} />
  ) : (
    <ImageOff size={24} strokeWidth={1.6} aria-hidden="true" />
  )
}
