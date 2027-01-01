import { ImagePlus, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'

import type { SearchCardDetail, SearchCardImageType } from '../api/searchCardApi'
import type { SearchCardDraftImage } from '../model/searchCardDraft'
import {
  MAX_SEARCH_CARD_IMAGES,
  SUPPORTED_SEARCH_CARD_IMAGE_TYPES,
  photoFeatureSchema,
} from '../model/searchCardSchemas'
import { FieldError, SearchSection } from './SearchCardFields'
import '../../../styles/edit-photos.css'

type SavedPhoto = NonNullable<SearchCardDetail['images']>[number]
export type EditPhoto = SavedPhoto | SearchCardDraftImage

type Props = {
  initial: SavedPhoto[]
  photos: EditPhoto[]
  changed: boolean
  disabled: boolean
  onChange: (photos: EditPhoto[]) => void
}

export function EditPhotos({ initial, photos, changed, disabled, onChange }: Props) {
  const [error, setError] = useState('')
  function change(next: EditPhoto[]) {
    setError('')
    onChange(next)
  }

  function pick(files: FileList | null, index?: number) {
    if (!files?.length) return
    const selected = Array.from(files, (file) => ({
      file,
      imageType: index === undefined ? ('ACTUAL' as const) : photos[index].imageType,
    }))
    const result = photoFeatureSchema.shape.images.safeParse(selected)
    if (!result.success) return setError(result.error.issues[0].message)
    if (selected.some(({ file }) => !file.size)) return setError('빈 파일은 올릴 수 없어요.')
    if (index !== undefined) {
      change(photos.map((photo, i) => (i === index ? selected[0] : photo)))
    } else if (photos.length + selected.length > MAX_SEARCH_CARD_IMAGES) {
      setError('사진은 최대 5장까지 올릴 수 있어요.')
    } else {
      change([...photos, ...selected])
    }
  }

  return (
    <SearchSection title="사진 (선택)">
      <div className="edit-photos">
        {photos.length > 0 ? (
          <p>사진을 바꾸면 분석 동의가 해제돼요.</p>
        ) : (
          <p>사진이 없어도 입력한 특징으로 수색할 수 있어요.</p>
        )}
        {photos.length > 0 && (
          <ul>
            {photos.map((photo, index) => {
              const label = `사진 ${index + 1}`
              return (
                <li key={index}>
                  {'file' in photo ? (
                    <PhotoPreview file={photo.file} label={label} />
                  ) : (
                    <img src={photo.imageUrl} alt={label} />
                  )}
                  <div>
                    <strong>{'file' in photo ? photo.file.name : label}</strong>
                    {'file' in photo ? (
                      <select
                        aria-label={label + ' 종류'}
                        value={photo.imageType}
                        disabled={disabled}
                        onChange={(event) =>
                          change(
                            photos.map((item, i) =>
                              i === index
                                ? { ...photo, imageType: event.target.value as SearchCardImageType }
                                : item,
                            ),
                          )
                        }
                      >
                        <option value="ACTUAL">실제 사진</option>
                        <option value="REFERENCE">참고 사진</option>
                      </select>
                    ) : (
                      <small>{photo.imageType === 'ACTUAL' ? '실제 사진' : '참고 사진'}</small>
                    )}
                  </div>
                  <label>
                    교체
                    <input
                      type="file"
                      accept={SUPPORTED_SEARCH_CARD_IMAGE_TYPES.join(',')}
                      aria-label={label + ' 교체'}
                      disabled={disabled}
                      onChange={(event) => {
                        pick(event.target.files, index)
                        event.target.value = ''
                      }}
                    />
                  </label>
                  <button
                    type="button"
                    aria-label={label + ' 삭제'}
                    disabled={disabled}
                    onClick={() => change(photos.filter((_, i) => i !== index))}
                  >
                    <Trash2 size={19} aria-hidden="true" />
                  </button>
                </li>
              )
            })}
          </ul>
        )}
        {photos.length < MAX_SEARCH_CARD_IMAGES && (
          <label className="edit-photos-add">
            <ImagePlus size={19} aria-hidden="true" />
            사진 추가 ({photos.length}/{MAX_SEARCH_CARD_IMAGES})
            <input
              type="file"
              multiple
              accept={SUPPORTED_SEARCH_CARD_IMAGE_TYPES.join(',')}
              aria-label="사진 추가"
              disabled={disabled}
              onChange={(event) => {
                pick(event.target.files)
                event.target.value = ''
              }}
            />
          </label>
        )}
        <FieldError message={error} />
        <p>JPG, PNG, WebP · 장당 10MB · 최대 5장</p>
        {changed && (
          <button type="button" disabled={disabled} onClick={() => change(initial)}>
            <Undo2 size={16} aria-hidden="true" /> 사진 변경 취소
          </button>
        )}
      </div>
    </SearchSection>
  )
}

function PhotoPreview({ file, label }: { file: File; label: string }) {
  const preview = useRef<HTMLImageElement>(null)
  useEffect(() => {
    if (!preview.current || !URL.createObjectURL) return
    const url = URL.createObjectURL(file)
    preview.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return <img ref={preview} alt={label} />
}
