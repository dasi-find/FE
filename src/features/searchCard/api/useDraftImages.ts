import { useEffect, useRef } from 'react'

import { getCurrentUser } from '../../auth/model/authSessionStore'
import type { SearchCardDraftImage } from '../model/searchCardDraft'
import { deleteSearchCardImage, uploadSearchCardImage } from './searchCardApi'

type Photo = SearchCardDraftImage | { id: number }

export function useDraftImages(photos: Photo[]) {
  const pending = useRef(new Map<SearchCardDraftImage, number>())
  const active = useRef(false)
  const owner = getCurrentUser()?.id

  useEffect(() => {
    const uploads = pending.current
    active.current = true
    return () => {
      active.current = false
      if (getCurrentUser()?.id === owner) discard([...uploads.values()])
      uploads.clear()
    }
  }, [owner])

  // Replacing a file or changing its type creates a new draft object.
  useEffect(() => {
    for (const [photo, id] of pending.current) {
      if (!photos.includes(photo)) {
        pending.current.delete(photo)
        if (getCurrentUser()?.id === owner) discard([id])
      }
    }
  }, [owner, photos])

  function checkActive() {
    if (!active.current || getCurrentUser()?.id !== owner) throw new Error('작업을 취소했어요.')
  }

  async function prepare() {
    checkActive()
    const results = await Promise.allSettled(
      photos.map(async (photo) => {
        if ('id' in photo) return photo.id
        const cached = pending.current.get(photo)
        if (cached !== undefined) return cached
        const { imageId } = await uploadSearchCardImage(photo.file, photo.imageType)
        if (getCurrentUser()?.id === owner) {
          if (active.current) pending.current.set(photo, imageId)
          else discard([imageId])
        }
        return imageId
      }),
    )
    checkActive()
    // Keep successful uploads for the next attempt, in the user's selection order.
    return results.map((result) => {
      if (result.status === 'rejected') throw result.reason
      return result.value
    })
  }

  function submit() {
    checkActive()
    // A lost response does not mean the write failed. Never delete possibly attached images.
    const ids = [...pending.current.values()]
    pending.current.clear()
    return () => {
      if (getCurrentUser()?.id === owner) discard(ids)
    }
  }

  return { prepare, submit }
}

function discard(ids: number[]) {
  void Promise.allSettled(ids.map((id) => deleteSearchCardImage(id)))
}
