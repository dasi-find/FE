import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { ApiError } from '../api/apiError'
import {
  deleteSearchCardImage,
  uploadSearchCardImage,
  getSearchCard,
  requestManualSearchCardAnalysis,
  requestSearchCardAnalysis,
  updateSearchCard,
  type SearchCardDetail,
} from '../features/searchCard/api/searchCardApi'
import { SearchCardEditPage } from './SearchCardEditPage'

vi.mock('../features/searchCard/api/searchCardApi', () => ({
  getSearchCard: vi.fn(),
  uploadSearchCardImage: vi.fn(),
  deleteSearchCardImage: vi.fn(),
  requestSearchCardAnalysis: vi.fn(),
  requestManualSearchCardAnalysis: vi.fn(),
  updateSearchCard: vi.fn(),
}))
vi.mock('../features/searchCard/components/KakaoPlacePicker', () => ({
  KakaoPlacePicker: ({
    query,
    onSelect,
  }: {
    query: string
    onSelect: (place: {
      placeName: string
      address: string
      latitude: number
      longitude: number
    }) => void
  }) => (
    <div data-testid="place-picker">
      <button
        type="button"
        onClick={() =>
          onSelect({
            placeName: query,
            address: '서울특별시 중구 세종대로 110',
            latitude: 37.5666,
            longitude: 126.9784,
          })
        }
      >
        테스트 장소 선택
      </button>
    </div>
  ),
}))

const upload = vi.mocked(uploadSearchCardImage)
const removeUpload = vi.mocked(deleteSearchCardImage)
const newImage = { imageId: 311, imageType: 'ACTUAL' as const, imageUrl: '/new.jpg' }
const file = new File(['new'], 'front.jpg', { type: 'image/jpeg' })
const mockedGetSearchCard = vi.mocked(getSearchCard)
const mockedAnalyze = vi.mocked(requestSearchCardAnalysis)
const mockedManual = vi.mocked(requestManualSearchCardAnalysis)
const mockedUpdateSearchCard = vi.mocked(updateSearchCard)

const searchCard: SearchCardDetail = {
  id: 12,
  itemName: '남색 카드지갑',
  status: 'ACTIVE',
  images: [{ id: 310, imageUrl: '/wallet.jpg', imageType: 'ACTUAL' }],
  category: 'WALLET',
  colors: ['남색', '검정'],
  brand: '다시찾음',
  material: '가죽',
  featureDescription: '모서리에 작은 흠집이 있어요.',
  lostDate: '2026-08-17',
  lostStartTime: '14:00:00',
  lostEndTime: '15:30:00',
  lostLocation: {
    placeName: '판교역 인근',
    address: '경기도 성남시 분당구 판교역로',
    latitude: 37.3947,
    longitude: 127.1112,
    description: '1번 출구에서 카페로 이동했어요.',
  },
  analysis: null,
  searchExpiresAt: '2026-09-16T23:59:59',
  candidateCount: 2,
  bestCandidateScore: 82.4,
}

describe('SearchCardEditPage', () => {
  beforeEach(() => {
    upload.mockReset().mockResolvedValue(newImage)
    removeUpload.mockReset().mockResolvedValue(null)
    mockedGetSearchCard.mockReset()
    mockedManual.mockReset().mockResolvedValue({
      analysisId: 903,
      photoAnalysisConsentSupported: true,
      category: searchCard.category,
      itemName: searchCard.itemName,
      colors: searchCard.colors,
      brand: null,
      materials: [],
      ocrText: null,
      features: [],
      modelVersion: 'manual-v1',
    })
    mockedAnalyze.mockReset().mockResolvedValue({
      analysisId: 802,
      photoAnalysisConsentSupported: true,
      category: 'WALLET',
      itemName: '카드지갑',
      colors: ['검정'],
      brand: null,
      materials: ['가죽'],
      ocrText: null,
      features: ['작은 흠집'],
      modelVersion: 'v2',
    })
    mockedUpdateSearchCard.mockReset().mockResolvedValue({
      searchCardId: 12,
      status: 'ACTIVE',
      rematchScheduled: false,
    })
  })

  it('기존 정보를 불러와 수정하고 상세 화면으로 돌아간다', async () => {
    const user = userEvent.setup()
    const updated = {
      ...searchCard,
      itemName: '검정 카드지갑',
      analysis: { features: ['작은 흠집'], modelVersion: 'v2' },
    }
    mockedGetSearchCard.mockResolvedValueOnce(searchCard).mockResolvedValueOnce(updated)
    const client = renderPage('/search-cards/12/edit')

    const itemNameInput = await screen.findByRole('textbox', { name: '물품명' })
    expect(itemNameInput).toHaveValue('남색 카드지갑')
    expect(screen.getByRole('textbox', { name: /대표 색상/ })).toHaveValue('남색, 검정')
    expect(screen.getByRole('button', { name: '대략적인 시간' })).toHaveClass('is-selected')
    expect(screen.getByTestId('place-picker')).toBeInTheDocument()

    await user.clear(itemNameInput)
    await user.type(itemNameInput, '검정 카드지갑')
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await screen.findByRole('button', { name: '변경사항 저장' })
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))

    await waitFor(() => expect(mockedUpdateSearchCard).toHaveBeenCalledTimes(1))
    expect(mockedAnalyze).toHaveBeenCalledWith(
      expect.objectContaining({
        itemName: '검정 카드지갑',
        featureDescription: searchCard.featureDescription,
        imageIds: [],
        photoAnalysisConsent: false,
      }),
    )
    expect(mockedAnalyze.mock.calls[0][0]).not.toHaveProperty('material')
    expect(mockedUpdateSearchCard).toHaveBeenCalledWith(
      12,
      expect.objectContaining({
        analysisId: 802,
        photoAnalysisConsent: false,
        material: '가죽',
        category: 'WALLET',
        itemName: '검정 카드지갑',
        color: ['남색', '검정'],
        lostStartTime: '14:00',
        lostEndTime: '15:30',
      }),
    )
    expect(mockedUpdateSearchCard.mock.calls[0][1]).not.toHaveProperty('imageIds')
    expect(await screen.findByText('상세 화면')).toBeInTheDocument()
    expect(mockedGetSearchCard).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(['search-card', 12])).toEqual(updated)
    expect(client.getQueryData(['candidate-check', 12])).toBeUndefined()
  })

  it('제안을 골라 반영한 다음 직접 고친 값과 검토한 분석 ID로 한 번만 저장한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12/edit')

    expect(await screen.findByRole('checkbox')).not.toBeChecked()
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '물품명 적용' }))
    expect(screen.getByLabelText('물품명')).toHaveValue('카드지갑')
    expect(screen.getByLabelText('대표 색상')).toHaveValue('남색, 검정')
    await user.click(screen.getByRole('button', { name: '물품명 되돌리기' }))
    expect(screen.getByLabelText('물품명')).toHaveValue(searchCard.itemName)
    await user.click(screen.getByRole('button', { name: '대표 색상 적용' }))
    await user.type(screen.getByLabelText('물품명'), ' 분실')
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '변경사항 저장' }))
    await screen.findByText('상세 화면')
    expect(mockedAnalyze).toHaveBeenCalledTimes(1)
    expect(mockedManual).not.toHaveBeenCalled()
    expect(mockedUpdateSearchCard).toHaveBeenCalledExactlyOnceWith(
      12,
      expect.objectContaining({
        analysisId: 802,
        itemName: '남색 카드지갑 분실',
        color: ['검정'],
        photoAnalysisConsent: false,
      }),
    )
  })

  it('다시 분석할 때 사용자가 수정한 내용을 보내고 마지막으로 검토한 결과만 저장한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12/edit')
    await user.click(await screen.findByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '물품명 적용' }))
    await user.type(screen.getByLabelText('물품명'), ' 분실')
    mockedAnalyze.mockResolvedValueOnce({
      analysisId: 804,
      photoAnalysisConsentSupported: true,
      category: 'WALLET',
      itemName: '지갑',
      colors: [],
      brand: null,
      materials: ['천'],
      ocrText: null,
      features: [],
      modelVersion: 'v2',
    })
    await user.click(screen.getByRole('button', { name: '다시 분석' }))
    await user.click(await screen.findByRole('button', { name: '천' }))
    expect(mockedAnalyze).toHaveBeenLastCalledWith(
      expect.objectContaining({
        itemName: '카드지갑 분실',
        imageIds: [],
        photoAnalysisConsent: false,
      }),
    )
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '변경사항 저장' }))
    await screen.findByText('상세 화면')
    expect(mockedUpdateSearchCard).toHaveBeenCalledExactlyOnceWith(
      12,
      expect.objectContaining({ analysisId: 804, material: '천', itemName: '카드지갑 분실' }),
    )
  })

  it('기존 사진 동의를 해제하면 제안을 비우고 사진은 그대로 두고 동의만 철회할 수 있다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard
      .mockResolvedValueOnce({ ...searchCard, photoAnalysisConsent: true })
      .mockResolvedValue({ ...searchCard, photoAnalysisConsent: false })
    renderPage('/search-cards/12/edit')
    expect(await screen.findByRole('checkbox')).toBeChecked()
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await screen.findByRole('button', { name: '물품명 적용' })
    expect(mockedAnalyze).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: [310], photoAnalysisConsent: true }),
    )
    await user.click(screen.getByRole('checkbox'))
    expect(screen.queryByRole('button', { name: '물품명 적용' })).not.toBeInTheDocument()
    expect(screen.getByRole('status')).toHaveTextContent('저장하면 기존 사진 분석 동의가 철회돼요')
    await user.click(screen.getByRole('button', { name: '분석 없이 저장' }))
    await screen.findByText('상세 화면')
    expect(mockedManual).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: [], photoAnalysisConsent: false }),
    )
    expect(mockedUpdateSearchCard).toHaveBeenCalledExactlyOnceWith(
      12,
      expect.objectContaining({ analysisId: 903, photoAnalysisConsent: false }),
    )
    expect(mockedUpdateSearchCard.mock.calls[0][1]).not.toHaveProperty('imageIds')
    expect(removeUpload).not.toHaveBeenCalled()
  })

  it('철회 후에도 서버에 동의가 남아 있으면 수정 완료로 표시하지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue({ ...searchCard, photoAnalysisConsent: true })
    renderPage('/search-cards/12/edit')
    await user.click(await screen.findByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: '분석 없이 저장' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/사진 분석 동의/)
    expect(screen.queryByText('상세 화면')).not.toBeInTheDocument()
  })

  it('사진에 동의하지 않고 글로만 제안을 확인한 뒤 취소하면 임시 파일도 올리지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12/edit')
    await user.upload(await screen.findByLabelText('사진 추가'), file)
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await screen.findByRole('button', { name: '변경사항 저장' })
    expect(mockedAnalyze).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: [], photoAnalysisConsent: false }),
    )
    await user.click(screen.getByRole('link', { name: '취소' }))
    await screen.findByText('상세 화면')
    expect(upload).not.toHaveBeenCalled()
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
  })

  it('제안 확인 후 사진을 교체하면 이전 동의와 제안을 사용하지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard
      .mockResolvedValueOnce({ ...searchCard, photoAnalysisConsent: true })
      .mockResolvedValueOnce({
        ...searchCard,
        photoAnalysisConsent: false,
        images: [{ id: 311, imageUrl: '/new.jpg', imageType: 'ACTUAL' }],
      })
    renderPage('/search-cards/12/edit')
    await user.click(await screen.findByRole('button', { name: 'AI 제안 확인' }))
    await screen.findByRole('button', { name: '변경사항 저장' })
    await user.upload(screen.getByLabelText('사진 1 교체'), file)
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    expect(screen.queryByRole('button', { name: '변경사항 저장' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '분석 없이 저장' }))
    await screen.findByText('상세 화면')
    expect(mockedManual).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: [], photoAnalysisConsent: false }),
    )
    expect(mockedUpdateSearchCard).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ imageIds: [311], photoAnalysisConsent: false, analysisId: 903 }),
    )
  })

  it('사진 분석 동의 후 저장할 때 열었던 카드 버전과 동의한 사진을 지정하고 충돌을 안내한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue({
      ...searchCard,
      analysis: { analysisId: 105, features: [], modelVersion: 'manual-v1' },
    })
    mockedUpdateSearchCard.mockRejectedValueOnce(new ApiError('충돌', 'COMMON4091', 409))
    renderPage('/search-cards/12/edit')
    await user.click(await screen.findByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: '분석 없이 저장' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/수정 화면을 다시 열어/)
    expect(mockedUpdateSearchCard).toHaveBeenCalledWith(
      12,
      expect.objectContaining({
        expectedAnalysisId: 105,
        analysisId: 903,
        imageIds: [310],
        photoAnalysisConsent: true,
      }),
    )
    expect(screen.queryByText('상세 화면')).not.toBeInTheDocument()
  })

  it('동의를 철회한 최신 카드가 있으면 예전 화면에서 사진을 분석하지 않는다', async () => {
    const user = userEvent.setup()
    const initial = {
      ...searchCard,
      photoAnalysisConsent: true,
      analysis: { analysisId: 105, features: [], modelVersion: 'manual-v1' },
    }
    mockedGetSearchCard.mockResolvedValueOnce(initial).mockResolvedValue({
      ...initial,
      photoAnalysisConsent: false,
      analysis: { ...initial.analysis, analysisId: 106 },
    })
    renderPage('/search-cards/12/edit')
    await user.click(await screen.findByRole('button', { name: 'AI 제안 확인' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/수정 화면을 다시 열어/)
    expect(mockedAnalyze).not.toHaveBeenCalled()
  })

  it.each(['추가', '삭제'])(
    '구버전 서버에서 사진 %s 시 미동의 사진 업로드와 저장을 건너뛴다',
    async (change) => {
      const user = userEvent.setup()
      mockedGetSearchCard.mockResolvedValue(searchCard)
      mockedManual.mockResolvedValueOnce({
        analysisId: 905,
        category: 'WALLET',
        itemName: '카드지갑',
        colors: [],
        brand: null,
        materials: [],
        ocrText: null,
        features: [],
        modelVersion: 'manual-v1',
      })
      renderPage('/search-cards/12/edit')
      if (change === '추가') await user.upload(await screen.findByLabelText('사진 추가'), file)
      else await user.click(await screen.findByRole('button', { name: '사진 1 삭제' }))
      await user.click(await screen.findByRole('button', { name: '분석 없이 저장' }))
      expect(await screen.findByRole('alert')).toHaveTextContent(/사진/)
      expect(upload).not.toHaveBeenCalled()
      expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
    },
  )

  it('기존 사진은 다시 올리지 않고 새 사진과 함께 분석·저장한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValueOnce(searchCard).mockResolvedValueOnce({
      ...searchCard,
      images: [
        { id: 310, imageUrl: '/wallet.jpg', imageType: 'ACTUAL' },
        { id: 311, imageUrl: '/new.jpg', imageType: 'REFERENCE' },
      ],
    })
    renderPage('/search-cards/12/edit')
    await user.upload(await screen.findByLabelText('사진 추가'), file)
    await user.selectOptions(screen.getByRole('combobox', { name: '사진 2 종류' }), 'REFERENCE')
    expect(upload).not.toHaveBeenCalled()
    expect(screen.getByRole('checkbox')).not.toBeChecked()
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))
    await screen.findByText('상세 화면')
    expect(upload).toHaveBeenCalledExactlyOnceWith(file, 'REFERENCE')
    expect(mockedAnalyze).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: [310, 311], photoAnalysisConsent: true }),
    )
    expect(mockedUpdateSearchCard).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ imageIds: [310, 311], photoAnalysisConsent: true }),
    )
    expect(removeUpload).not.toHaveBeenCalled()
  })

  it('기존 사진을 교체하고 저장이 끝날 때까지 기존 파일을 직접 삭제하지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValueOnce(searchCard).mockResolvedValueOnce({
      ...searchCard,
      images: [{ id: 311, imageUrl: '/new.jpg', imageType: 'ACTUAL' }],
    })
    renderPage('/search-cards/12/edit')
    expect(await screen.findByRole('img', { name: '사진 1' })).toHaveAttribute('src', '/wallet.jpg')
    await user.upload(screen.getByLabelText('사진 1 교체'), file)
    expect(screen.getByText(file.name)).toBeInTheDocument()
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))
    await screen.findByText('상세 화면')
    expect(upload).toHaveBeenCalledExactlyOnceWith(file, 'ACTUAL')
    expect(mockedAnalyze).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: [311], photoAnalysisConsent: true }),
    )
    expect(mockedUpdateSearchCard).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ imageIds: [311], photoAnalysisConsent: true }),
    )
    expect(removeUpload).not.toHaveBeenCalled()
  })

  it('모든 사진을 지우면 분석과 수정에 빈 배열을 전달한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard
      .mockResolvedValueOnce(searchCard)
      .mockResolvedValueOnce({ ...searchCard, images: [] })
    renderPage('/search-cards/12/edit')
    await user.click(await screen.findByRole('button', { name: '사진 1 삭제' }))
    expect(screen.queryByRole('checkbox')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))
    await screen.findByText('상세 화면')
    expect(mockedAnalyze).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: [], photoAnalysisConsent: false }),
    )
    expect(mockedUpdateSearchCard).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ imageIds: [], photoAnalysisConsent: false }),
    )
    expect(removeUpload).not.toHaveBeenCalled()
  })

  it('저장 전 사진 변경을 취소하거나 화면을 나가면 서버에 올리지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12/edit')
    await user.upload(await screen.findByLabelText('사진 1 교체'), file)
    await user.click(screen.getByRole('button', { name: '사진 변경 취소' }))
    expect(screen.getByRole('img', { name: '사진 1' })).toHaveAttribute('src', '/wallet.jpg')
    await user.upload(screen.getByLabelText('사진 추가'), file)
    await user.click(screen.getByRole('link', { name: '취소' }))
    await screen.findByText('상세 화면')
    expect(upload).not.toHaveBeenCalled()
    expect(removeUpload).not.toHaveBeenCalled()
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
  })

  it('글로 제안을 검토한 뒤 사진 업로드가 실패하면 검토를 반복하지 않고 저장을 재시도한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValueOnce(searchCard).mockResolvedValueOnce({
      ...searchCard,
      images: [{ id: 311, imageUrl: '/new.jpg', imageType: 'ACTUAL' }],
    })
    upload.mockRejectedValueOnce(new Error('업로드 실패'))
    renderPage('/search-cards/12/edit')
    await user.upload(await screen.findByLabelText('사진 1 교체'), file)
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '물품명 적용' }))
    await user.click(screen.getByRole('button', { name: '변경사항 저장' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('사진을 올리지 못했어요')
    expect(screen.getByLabelText('물품명')).toHaveValue('카드지갑')
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
    await user.click(screen.getByRole('button', { name: '변경사항 저장' }))
    await screen.findByText('상세 화면')
    expect(mockedAnalyze).toHaveBeenCalledOnce()
    expect(mockedUpdateSearchCard).toHaveBeenCalledExactlyOnceWith(
      12,
      expect.objectContaining({
        analysisId: 802,
        itemName: '카드지갑',
        imageIds: [311],
        photoAnalysisConsent: false,
      }),
    )
  })

  it('사진 개수·형식·크기를 검사하고 기존 사진을 유지한다', async () => {
    const user = userEvent.setup({ applyAccept: false })
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12/edit')
    const add = await screen.findByLabelText('사진 추가')
    await user.upload(add, Array(5).fill(file))
    expect(screen.getByRole('alert')).toHaveTextContent('최대 5장')
    await user.upload(add, new File(['x'], 'image.gif', { type: 'image/gif' }))
    expect(screen.getByRole('alert')).toHaveTextContent('JPG, PNG, WebP')
    const large = new File(['x'], 'large.jpg', { type: 'image/jpeg' })
    Object.defineProperty(large, 'size', { value: 10 * 1024 * 1024 + 1 })
    await user.upload(screen.getByLabelText('사진 1 교체'), large)
    expect(screen.getByRole('alert')).toHaveTextContent('10MB')
    expect(screen.getByRole('img', { name: '사진 1' })).toHaveAttribute('src', '/wallet.jpg')
    expect(upload).not.toHaveBeenCalled()
  })

  it('사진을 바꾸지 않으면 분석 없이도 기존 사진을 유지하며 저장한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    renderPage('/search-cards/12/edit')
    const material = await screen.findByLabelText('재질 (선택)')
    await user.clear(material)
    await user.type(material, '천')
    await user.click(screen.getByRole('button', { name: '분석 없이 저장' }))
    await screen.findByText('상세 화면')
    expect(mockedAnalyze).not.toHaveBeenCalled()
    expect(mockedManual).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ imageIds: [], photoAnalysisConsent: false }),
    )
    expect(mockedUpdateSearchCard).toHaveBeenCalledExactlyOnceWith(
      12,
      expect.objectContaining({ material: '천', analysisId: 903, photoAnalysisConsent: false }),
    )
    expect(mockedUpdateSearchCard.mock.calls[0][1]).not.toHaveProperty('imageIds')
  })

  it.each(['업로드', '분석'])(
    '%s 실패 후 분석 없이 저장할 때 성공한 사진은 재사용하고 변경사항을 유지한다',
    async (step) => {
      const user = userEvent.setup()
      const more = step === '업로드'
      const ids = more ? [310, 311, 312] : [310, 311]
      mockedGetSearchCard.mockResolvedValueOnce(searchCard).mockResolvedValueOnce({
        ...searchCard,
        images: ids.map((id) => ({ id, imageUrl: '/test.jpg', imageType: 'ACTUAL' })),
      })
      if (step === '업로드')
        upload
          .mockResolvedValueOnce(newImage)
          .mockRejectedValueOnce(new Error())
          .mockResolvedValueOnce({ ...newImage, imageId: 312 })
      if (step === '분석') mockedAnalyze.mockRejectedValueOnce(new Error())
      renderPage('/search-cards/12/edit')
      await user.upload(
        await screen.findByLabelText('사진 추가'),
        step === '업로드' ? [file, new File(['x'], 'back.jpg', { type: 'image/jpeg' })] : file,
      )
      await user.click(screen.getByRole('checkbox'))
      await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
      await screen.findByRole('alert')
      expect(screen.getByText(file.name)).toBeInTheDocument()
      if (!more) expect(screen.getByRole('alert')).toHaveTextContent('분석 없이 저장')
      expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
      await user.click(screen.getByRole('checkbox'))
      await user.click(screen.getByRole('button', { name: '분석 없이 저장' }))
      await screen.findByText('상세 화면')
      expect(mockedManual).toHaveBeenCalledExactlyOnceWith(
        expect.objectContaining({ imageIds: [], photoAnalysisConsent: false }),
      )
      expect(mockedUpdateSearchCard).toHaveBeenCalledExactlyOnceWith(
        12,
        expect.objectContaining({ imageIds: ids, analysisId: 903, photoAnalysisConsent: false }),
      )
      expect(upload).toHaveBeenCalledTimes(more ? 3 : 1)
      expect(removeUpload).not.toHaveBeenCalled()
    },
  )

  it('저장 요청이 거절되면 새로 올린 사진만 정리한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    mockedUpdateSearchCard.mockRejectedValueOnce(new ApiError('입력 오류', 'COMMON4001', 400))
    renderPage('/search-cards/12/edit')
    await user.upload(await screen.findByLabelText('사진 추가'), file)
    await user.click(screen.getByRole('button', { name: '분석 없이 저장' }))
    await screen.findByRole('alert')
    expect(screen.getByText(file.name)).toBeInTheDocument()
    expect(removeUpload).toHaveBeenCalledExactlyOnceWith(311)
  })

  it('분석 실패 후 취소하면 새로 올린 사진만 정리한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    mockedAnalyze.mockRejectedValueOnce(new Error())
    renderPage('/search-cards/12/edit')
    await user.upload(await screen.findByLabelText('사진 추가'), file)
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await screen.findByRole('alert')
    expect(removeUpload).not.toHaveBeenCalled()
    await user.click(screen.getByRole('link', { name: '취소' }))
    await screen.findByText('상세 화면')
    expect(removeUpload).toHaveBeenCalledExactlyOnceWith(311)
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
  })

  it('저장 전에 돌아가면 업로드가 늦게 완료돼도 임시 사진을 정리하고 저장하지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    let resolveUpload!: (value: typeof newImage) => void
    upload.mockReturnValueOnce(
      new Promise((resolve) => {
        resolveUpload = resolve
      }),
    )
    renderPage('/search-cards/12/edit')
    await user.upload(await screen.findByLabelText('사진 추가'), file)
    await user.click(screen.getByRole('checkbox'))
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await waitFor(() => expect(upload).toHaveBeenCalled())
    await user.click(screen.getByRole('link', { name: '수색카드 상세로 돌아가기' }))
    await screen.findByText('상세 화면')
    resolveUpload(newImage)
    await waitFor(() => expect(removeUpload).toHaveBeenCalledExactlyOnceWith(311))
    expect(mockedAnalyze).not.toHaveBeenCalled()
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
  })

  it.each(['저장 응답 유실', '상세 불일치', '재조회 실패'])(
    '%s 시 저장 여부가 모호한 사진을 삭제하지 않고 확인을 안내한다',
    async (step) => {
      const user = userEvent.setup()
      mockedGetSearchCard.mockResolvedValue(searchCard)
      if (step === '저장 응답 유실')
        mockedUpdateSearchCard.mockRejectedValueOnce(new ApiError('시간 초과', 'NETWORK_ERROR'))
      if (step === '재조회 실패')
        mockedGetSearchCard
          .mockResolvedValueOnce(searchCard)
          .mockRejectedValueOnce(new Error('실패'))
      renderPage('/search-cards/12/edit')
      await user.upload(await screen.findByLabelText('사진 추가'), file)
      await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
      await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))
      expect(await screen.findByText(/사진 변경을 확인하지 못했어요/)).toBeInTheDocument()
      expect(screen.queryByText('상세 화면')).not.toBeInTheDocument()
      expect(removeUpload).not.toHaveBeenCalled()
    },
  )

  it('텍스트 분석으로 다른 재질이 제안돼도 사용자가 확정한 재질을 저장한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    mockedAnalyze.mockResolvedValueOnce({
      analysisId: 805,
      photoAnalysisConsentSupported: true,
      category: 'WALLET',
      itemName: searchCard.itemName,
      colors: searchCard.colors,
      brand: null,
      materials: ['천'],
      ocrText: null,
      features: ['작은 흠집'],
      modelVersion: 'text-rules-v1',
    })
    renderPage('/search-cards/12/edit')

    const material = await screen.findByRole('textbox', { name: '재질 (선택)' })
    expect(material).toHaveValue('가죽')
    await user.clear(material)
    await user.type(material, '인조 가죽')
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))
    await screen.findByText('상세 화면')

    expect(mockedUpdateSearchCard).toHaveBeenCalledWith(
      12,
      expect.objectContaining({ analysisId: 805, material: '인조 가죽' }),
    )
  })

  it.each(['AI 제안 확인', '분석 없이 저장'])(
    '%s 시 필수 정보가 없으면 API를 호출하지 않고 오류를 표시한다',
    async (action) => {
      const user = userEvent.setup()
      mockedGetSearchCard.mockResolvedValue(searchCard)
      renderPage('/search-cards/12/edit')

      const itemNameInput = await screen.findByRole('textbox', { name: '물품명' })
      await user.clear(itemNameInput)
      await user.clear(screen.getByRole('textbox', { name: '기억나는 특징' }))
      await user.click(screen.getByRole('button', { name: action }))

      expect(screen.getByText('물품명을 입력해 주세요.')).toBeInTheDocument()
      expect(screen.getByText('기억나는 특징을 입력해 주세요.')).toBeInTheDocument()
      expect(mockedManual).not.toHaveBeenCalled()
      expect(mockedAnalyze).not.toHaveBeenCalled()
      expect(mockedUpdateSearchCard).not.toHaveBeenCalled()
    },
  )

  it('수정한 카드의 이전 후보 목록과 상세만 캐시에서 제거한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    mockedUpdateSearchCard.mockResolvedValueOnce({
      searchCardId: 12,
      status: 'ACTIVE',
      rematchScheduled: true,
      matchingStatus: 'QUEUED',
    })
    const client = renderPage('/search-cards/12/edit')
    client.setQueryData(['candidates', 12], { pages: [] })
    client.setQueryData(['candidate', 301], { searchCardId: 12 })
    client.setQueryData(['candidates', 13], { pages: [] })
    client.setQueryData(['candidate', 302], { searchCardId: 13 })

    await user.click(await screen.findByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))
    await screen.findByText('상세 화면')

    expect(client.getQueryData(['candidates', 12])).toBeUndefined()
    expect(client.getQueryData(['candidate', 301])).toBeUndefined()
    expect(client.getQueryData(['candidates', 13])).toEqual({ pages: [] })
    expect(client.getQueryData(['candidate', 302])).toEqual({ searchCardId: 13 })
    expect(client.getQueryData(['candidate-check', 12])).toBeTruthy()
    client.clear()
  })

  it.each(['분석', '수정'])('%s 실패 시 상세 캐시와 입력한 내용을 유지한다', async (step) => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue(searchCard)
    if (step === '분석') mockedAnalyze.mockRejectedValueOnce(new Error('분석 실패'))
    else mockedUpdateSearchCard.mockRejectedValueOnce(new Error('저장 실패'))
    const client = renderPage('/search-cards/12/edit')
    client.setQueryData(['candidates', 12], { pages: [] })
    client.setQueryData(['candidate', 301], { searchCardId: 12 })

    const input = await screen.findByRole('textbox', { name: '물품명' })
    await user.clear(input)
    await user.type(input, '새 지갑')
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    if (step === '수정')
      await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('저장하지 못했어요')
    expect(input).toHaveValue('새 지갑')
    expect(mockedUpdateSearchCard).toHaveBeenCalledTimes(step === '분석' ? 0 : 1)
    expect(mockedGetSearchCard).toHaveBeenCalledOnce()
    expect(client.getQueryData(['search-card', 12])).toEqual(searchCard)
    expect(client.getQueryData(['candidates', 12])).toEqual({ pages: [] })
    expect(client.getQueryData(['candidate', 301])).toEqual({ searchCardId: 12 })
  })

  it('수정 후 상세 재조회 실패 시 수정 응답으로 상세 캐시를 덮어쓰지 않는다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard
      .mockResolvedValueOnce(searchCard)
      .mockRejectedValueOnce(new Error('조회 실패'))
    const client = renderPage('/search-cards/12/edit')
    await user.click(await screen.findByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))

    expect(await screen.findByText('상세 화면')).toBeInTheDocument()
    expect(mockedGetSearchCard).toHaveBeenCalledTimes(2)
    expect(client.getQueryData(['search-card', 12])).toEqual(searchCard)
    expect(client.getQueryState(['search-card', 12])?.isInvalidated).toBe(true)
  })

  it('장소명을 직접 바꾸면 지도 위치를 다시 선택하도록 안내한다', async () => {
    const user = userEvent.setup()
    mockedGetSearchCard.mockResolvedValue({ ...searchCard, images: [] })
    renderPage('/search-cards/12/edit')

    const placeNameInput = await screen.findByRole('textbox', { name: '장소명' })
    await user.clear(placeNameInput)
    await user.type(placeNameInput, '서울시청')
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))

    expect(screen.getByText('카카오맵 검색 결과에서 장소를 선택해 주세요.')).toBeInTheDocument()
    expect(mockedUpdateSearchCard).not.toHaveBeenCalled()

    await user.click(screen.getByRole('button', { name: '테스트 장소 선택' }))
    await user.click(screen.getByRole('button', { name: 'AI 제안 확인' }))
    await user.click(await screen.findByRole('button', { name: '변경사항 저장' }))

    await waitFor(() => expect(mockedUpdateSearchCard).toHaveBeenCalledTimes(1))
    expect(mockedAnalyze).toHaveBeenCalledWith(expect.objectContaining({ imageIds: [] }))
    expect(mockedUpdateSearchCard).toHaveBeenCalledWith(
      12,
      expect.objectContaining({
        lostLocation: expect.objectContaining({
          placeName: '서울시청',
          latitude: 37.5666,
          longitude: 126.9784,
        }),
      }),
    )
  })

  it('잘못된 ID는 조회하지 않고 목록 이동을 안내한다', () => {
    renderPage('/search-cards/wrong/edit')

    expect(screen.getByRole('alert')).toHaveTextContent('잘못된 수색카드예요.')
    expect(screen.getByRole('link', { name: '목록으로 돌아가기' })).toHaveAttribute(
      'href',
      '/search-cards',
    )
    expect(mockedGetSearchCard).not.toHaveBeenCalled()
  })

  it('수색 중이 아닌 카드는 수정 화면을 열지 않는다', async () => {
    mockedGetSearchCard.mockResolvedValue({ ...searchCard, status: 'CLOSED' })
    renderPage('/search-cards/12/edit')

    expect(await screen.findByRole('alert')).toHaveTextContent('수정할 수 없는 수색카드예요.')
    expect(screen.getByRole('link', { name: '상세로 돌아가기' })).toHaveAttribute(
      'href',
      '/search-cards/12',
    )
    expect(screen.queryByRole('button', { name: 'AI 제안 확인' })).not.toBeInTheDocument()
  })
})

function renderPage(initialEntry: string) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: Infinity } },
  })

  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={[initialEntry]}>
        <Routes>
          <Route path="/search-cards/:searchCardId/edit" element={<SearchCardEditPage />} />
          <Route path="/search-cards/:searchCardId" element={<p>상세 화면</p>} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return queryClient
}
