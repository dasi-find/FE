import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createSearchCard,
  deleteSearchCardImage,
  getSearchCard,
  getSearchCardAnalysis,
  requestSearchCardAnalysis,
  uploadSearchCardImage,
  type SearchCardDetail,
} from '../features/searchCard/api/searchCardApi'
import { NewSearchCardPage } from './NewSearchCardPage'

vi.mock('../features/searchCard/api/searchCardApi', () => ({
  uploadSearchCardImage: vi.fn(),
  deleteSearchCardImage: vi.fn(),
  getSearchCard: vi.fn(),
  getSearchCardAnalysis: vi.fn(),
  requestSearchCardAnalysis: vi.fn(),
  createSearchCard: vi.fn(),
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
    <button
      type="button"
      onClick={() =>
        onSelect({
          placeName: query,
          address: '경기도 성남시 분당구 판교역로 160',
          latitude: 37.3947,
          longitude: 127.1112,
        })
      }
    >
      테스트 장소 선택
    </button>
  ),
}))

const mockedUpload = vi.mocked(uploadSearchCardImage)
const mockedDeleteImage = vi.mocked(deleteSearchCardImage)
const mockedGetCard = vi.mocked(getSearchCard)
const mockedGetAnalysis = vi.mocked(getSearchCardAnalysis)
const mockedAnalysis = vi.mocked(requestSearchCardAnalysis)
const mockedCreate = vi.mocked(createSearchCard)

const textAnalysis = {
  analysisId: 811,
  category: 'WALLET',
  itemName: '카드지갑',
  colors: ['남색'],
  brand: null,
  materials: ['가죽'],
  ocrText: null,
  features: ['앞면에 은색 로고가 있는 가죽 지갑'],
  modelVersion: 'text-rules-v1',
}

async function reviewCard(user: ReturnType<typeof userEvent.setup>, files: File[] = []) {
  const client = renderPage()
  await user.click(screen.getByRole('button', { name: '지갑' }))
  await user.type(screen.getByLabelText('물품명'), '카드지갑')
  await user.type(screen.getByLabelText('대표 색상'), '남색')
  await user.click(screen.getByRole('button', { name: '다음' }))
  if (files.length) await user.upload(screen.getByLabelText(/사진 추가/), files)
  await user.type(screen.getByLabelText('기억나는 특징'), textAnalysis.features[0])
  await user.click(screen.getByRole('button', { name: '다음' }))
  await user.type(screen.getByLabelText('날짜'), '2026-08-17')
  await user.type(screen.getByLabelText('장소명'), '판교역')
  await user.click(screen.getByRole('button', { name: '테스트 장소 선택' }))
  await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))
  await screen.findByRole('heading', { name: '특징을 정리했어요.' })
  return client
}

describe('NewSearchCardPage', () => {
  beforeEach(() => {
    mockedUpload.mockReset()
    mockedDeleteImage.mockReset()
    mockedGetCard.mockReset()
    mockedGetAnalysis.mockReset()
    mockedAnalysis.mockReset()
    mockedCreate.mockReset().mockResolvedValue({
      searchCardId: 12,
      status: 'ACTIVE',
      searchExpiresAt: '2026-09-16T23:59:59',
      initialCandidateCount: 0,
    })
  })

  it('1단계 필수 기본정보를 검증한다', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: '다음' }))

    expect(await screen.findByText('카테고리를 선택해 주세요.')).toBeInTheDocument()
    expect(screen.getByText('물품명을 입력해 주세요.')).toBeInTheDocument()
    expect(screen.getByText('대표 색상을 입력해 주세요.')).toBeInTheDocument()
  })

  it('입력한 값을 유지하면서 단계가 바뀔 때마다 새 제목으로 초점을 옮긴다', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: '가방' }))
    await user.type(screen.getByLabelText('물품명'), '백팩')
    await user.type(screen.getByLabelText('대표 색상'), '초록')
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '2')
    expect(screen.getByRole('heading')).toHaveFocus()

    await user.type(screen.getByLabelText('기억나는 특징'), '작은 가죽 손잡이')
    await user.click(screen.getByRole('button', { name: '이전 단계' }))
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '1')
    expect(screen.getByRole('heading')).toHaveFocus()
    expect(screen.getByRole('button', { name: '가방', pressed: true })).toBeInTheDocument()
    expect(screen.getByLabelText('물품명')).toHaveValue('백팩')

    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.getByLabelText('기억나는 특징')).toHaveValue('작은 가죽 손잡이')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '대략적인 시간' }))
    expect(screen.getByLabelText('시작 시간')).toBeInTheDocument()
    expect(screen.getByLabelText('종료 시간')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))
    expect(screen.getByText('카카오맵 검색 결과에서 장소를 선택해 주세요.')).toBeInTheDocument()
    expect(mockedAnalysis).not.toHaveBeenCalled()
  })

  it('세 단계 입력을 유지하고 분석 후 수색을 시작한다', async () => {
    const user = userEvent.setup()
    mockedAnalysis.mockResolvedValue({
      analysisId: 801,
      category: 'WALLET',
      itemName: '카드지갑',
      colors: ['남색', '검정'],
      brand: null,
      materials: ['가죽'],
      ocrText: null,
      features: ['은색 로고', '모서리 긁힘'],
      modelVersion: 'v1',
    })
    mockedCreate.mockResolvedValue({
      searchCardId: 12,
      status: 'ACTIVE',
      searchExpiresAt: '2026-09-16T23:59:59',
      initialCandidateCount: 3,
    })
    const queryClient = renderPage()
    queryClient.setQueryData(['home-summary'], { activeSearchCards: [] })
    queryClient.setQueryData(['search-cards', 'ACTIVE', 0], { content: [] })

    await user.click(screen.getByRole('button', { name: '지갑' }))
    await user.type(screen.getByLabelText('물품명'), '남색 카드지갑')
    await user.type(screen.getByLabelText(/대표 색상/), '남색, 검정')
    await user.click(screen.getByRole('button', { name: '다음' }))
    expect(screen.getByRole('heading', { name: /눈에 띄는 특징이.*있었나요/ })).toBeInTheDocument()

    await user.type(screen.getByLabelText('기억나는 특징'), '은색 로고와 모서리 긁힘')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.type(screen.getByLabelText('날짜'), '2026-08-17')
    await user.type(screen.getByLabelText('장소명'), '판교역 스타벅스')
    await user.type(screen.getByLabelText('주소'), '경기도 성남시 분당구 판교역로 166')
    await user.click(screen.getByRole('button', { name: '테스트 장소 선택' }))
    await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))

    expect(await screen.findByRole('heading', { name: '특징을 정리했어요.' })).toBeInTheDocument()
    expect(mockedUpload).not.toHaveBeenCalled()
    expect(mockedAnalysis).toHaveBeenCalledWith(
      expect.objectContaining({
        category: 'WALLET',
        itemName: '남색 카드지갑',
        color: ['남색', '검정'],
        imageIds: [],
        lostStartTime: null,
        lostEndTime: null,
        lostLocation: expect.objectContaining({ placeName: '판교역 스타벅스' }),
      }),
    )

    mockedGetAnalysis.mockResolvedValueOnce({
      analysisId: 801,
      category: 'WALLET',
      itemName: '카드지갑',
      colors: ['남색'],
      brand: null,
      materials: ['가죽'],
      ocrText: null,
      features: ['최신 분석 특징'],
      modelVersion: 'v2',
    })
    await user.click(screen.getByText('원래 분석 결과 보기'))
    await user.click(screen.getByRole('button', { name: '최신 분석 결과 불러오기' }))

    expect(await screen.findByText('최신 분석 특징')).toBeInTheDocument()
    expect(mockedGetAnalysis).toHaveBeenCalledWith(801)

    mockedGetAnalysis.mockRejectedValueOnce(new Error('최신 결과를 불러오지 못했어요.'))
    await user.click(screen.getByRole('button', { name: '최신 분석 결과 불러오기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('최신 결과를 불러오지 못했어요.')
    expect(screen.getByText('최신 분석 특징')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: '이 내용으로 수색 시작' }))
    expect(
      await screen.findByRole('heading', { name: '수색카드를 등록했어요.' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '현재 확인할 후보 3개' })).toHaveAttribute(
      'href',
      '/search-cards/12/candidates',
    )
    expect(mockedGetCard).not.toHaveBeenCalled()
    expect(queryClient.getQueryState(['home-summary'])?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(['search-cards', 'ACTIVE', 0])?.isInvalidated).toBe(true)
  })

  it('처음에 후보가 없어도 저장된 후보가 생기면 다시 등록하지 않고 목록으로 연결한다', async () => {
    const user = userEvent.setup()
    mockedAnalysis.mockResolvedValue(textAnalysis)
    const client = await reviewCard(user)
    const card = { id: 12, status: 'ACTIVE', candidateCount: 0 } as SearchCardDetail
    mockedGetCard.mockResolvedValueOnce(card).mockResolvedValue({ ...card, candidateCount: 2 })
    vi.useFakeTimers()
    try {
      await act(async () => {
        fireEvent.click(screen.getByRole('button', { name: '이 내용으로 수색 시작' }))
      })
      expect(screen.getByRole('status')).toHaveTextContent('비슷한 후보가 있는지 확인')
      client.setQueryData(['home-summary'], {})
      client.setQueryData(['search-cards', 'ACTIVE', 0], {})
      client.setQueryData(['candidates', 12], { pages: [] })
      await act(async () => vi.advanceTimersByTimeAsync(3005))
      expect(screen.getByRole('link', { name: '현재 확인할 후보 2개' })).toHaveAttribute(
        'href',
        '/search-cards/12/candidates',
      )
      expect(mockedGetCard).toHaveBeenCalledTimes(2)
      expect(mockedCreate).toHaveBeenCalledOnce()
      expect(client.getQueryState(['home-summary'])?.isInvalidated).toBe(true)
      expect(client.getQueryState(['search-cards', 'ACTIVE', 0])?.isInvalidated).toBe(true)
      expect(client.getQueryState(['candidates', 12])?.isInvalidated).toBe(true)
    } finally {
      vi.useRealTimers()
    }
  })

  it('사진 없이 분석한 원문을 유지하고 확인 화면에서 수정한 값으로 등록한다', async () => {
    const user = userEvent.setup()
    mockedAnalysis.mockResolvedValue(textAnalysis)
    mockedGetAnalysis.mockResolvedValue({ ...textAnalysis, materials: ['천'] })
    await reviewCard(user)

    expect(screen.getByLabelText('기억나는 특징')).toHaveValue(textAnalysis.features[0])
    expect(screen.getByLabelText('재질 (선택)')).toHaveValue('가죽')
    await user.click(screen.getByRole('button', { name: '가방' }))
    await user.clear(screen.getByLabelText('물품명'))
    await user.type(screen.getByLabelText('물품명'), ' 미니백 ')
    await user.type(screen.getByLabelText('대표 색상'), '， 검정')
    await user.type(screen.getByLabelText('브랜드 (선택)'), 'Refind')
    await user.clear(screen.getByLabelText('재질 (선택)'))
    await user.clear(screen.getByLabelText('기억나는 특징'))
    await user.type(screen.getByLabelText('기억나는 특징'), '로고 안쪽에 긁힘')
    await user.click(screen.getByText('원래 분석 결과 보기'))
    await user.click(screen.getByRole('button', { name: '최신 분석 결과 불러오기' }))
    expect(await screen.findByText('천')).toBeInTheDocument()
    expect(screen.getByLabelText('재질 (선택)')).toHaveValue('')
    expect(screen.getByLabelText('물품명')).toHaveValue(' 미니백 ')

    await user.click(screen.getByRole('button', { name: '이 내용으로 수색 시작' }))
    expect(await screen.findByRole('link', { name: '등록한 수색카드 보기' })).toHaveAttribute(
      'href',
      '/search-cards/12',
    )
    expect(screen.queryByText(/후보 0개/)).not.toBeInTheDocument()
    expect(mockedUpload).not.toHaveBeenCalled()
    expect(mockedAnalysis).toHaveBeenCalledOnce()
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        analysisId: 811,
        category: 'BAG',
        itemName: '미니백',
        color: ['남색', '검정'],
        brand: 'Refind',
        material: null,
        featureDescription: '로고 안쪽에 긁힘',
        imageIds: [],
      }),
    )
  })

  it('확인 단계에서 잘못된 입력을 다시 검증하고 선택한 재질을 유지한다', async () => {
    const user = userEvent.setup()
    mockedAnalysis.mockResolvedValue({ ...textAnalysis, materials: ['가죽', '금속'] })
    await reviewCard(user)
    expect(screen.getByLabelText('재질 (선택)')).toHaveValue('')
    await user.click(screen.getByRole('button', { name: '금속' }))
    await user.clear(screen.getByLabelText('물품명'))
    await user.type(screen.getByLabelText('대표 색상'), ', 남색')
    await user.clear(screen.getByLabelText('기억나는 특징'))
    await user.click(screen.getByRole('button', { name: '이 내용으로 수색 시작' }))
    expect(screen.getByText('물품명을 입력해 주세요.')).toBeInTheDocument()
    expect(screen.getByText('같은 색상은 한 번만 입력해 주세요.')).toBeInTheDocument()
    expect(screen.getByText('기억나는 특징을 입력해 주세요.')).toBeInTheDocument()
    expect(mockedCreate).not.toHaveBeenCalled()
    expect(screen.getByLabelText('재질 (선택)')).toHaveValue('금속')
    await user.click(screen.getByRole('button', { name: '이전 단계' }))
    await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))
    expect(mockedAnalysis).toHaveBeenCalledOnce()
    expect(screen.getByText('물품명을 입력해 주세요.')).toBeInTheDocument()
  })

  it('사진을 분석하지 않았다고 안내하고 돌아가서 삭제한 사진만 정리한다', async () => {
    const user = userEvent.setup()
    mockedAnalysis.mockResolvedValueOnce(textAnalysis).mockResolvedValueOnce({
      ...textAnalysis,
      analysisId: 812,
      materials: ['천'],
    })
    mockedUpload
      .mockResolvedValueOnce({ imageId: 501, imageUrl: '/a', imageType: 'ACTUAL' })
      .mockResolvedValueOnce({ imageId: 502, imageUrl: '/b', imageType: 'ACTUAL' })
    mockedDeleteImage.mockResolvedValue(null)
    await reviewCard(user, [
      new File(['a'], 'front.png', { type: 'image/png' }),
      new File(['b'], 'back.png', { type: 'image/png' }),
    ])
    expect(screen.getByText(/입력한 글만 분석했어요/)).toBeInTheDocument()
    await user.clear(screen.getByLabelText('재질 (선택)'))
    await user.type(screen.getByLabelText('재질 (선택)'), '합성 가죽')
    await user.click(screen.getByRole('button', { name: '사진·분실 정보 수정' }))
    await user.click(screen.getByRole('button', { name: 'front.png 삭제' }))
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))
    expect(await screen.findByLabelText('재질 (선택)')).toHaveValue('합성 가죽')
    await user.click(screen.getByRole('button', { name: '이 내용으로 수색 시작' }))
    await screen.findByRole('link', { name: '등록한 수색카드 보기' })
    expect(mockedUpload).toHaveBeenCalledTimes(2)
    expect(mockedDeleteImage).toHaveBeenCalledTimes(1)
    expect(mockedDeleteImage).toHaveBeenCalledWith(501)
    expect(mockedAnalysis).toHaveBeenLastCalledWith(expect.objectContaining({ imageIds: [502] }))
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        imageIds: [502],
        material: '합성 가죽',
        analysisId: 812,
      }),
    )
  })

  it('재분석 실패 후 다시 시도하면 기존 사진을 보존하고 추가한 사진만 다시 올린다', async () => {
    const user = userEvent.setup()
    mockedAnalysis
      .mockResolvedValueOnce(textAnalysis)
      .mockRejectedValueOnce(new Error('분석 서버에 연결하지 못했어요.'))
      .mockResolvedValueOnce({ ...textAnalysis, analysisId: 812 })
    mockedUpload
      .mockResolvedValueOnce({ imageId: 501, imageUrl: '/a', imageType: 'ACTUAL' })
      .mockResolvedValueOnce({ imageId: 502, imageUrl: '/b', imageType: 'ACTUAL' })
      .mockResolvedValueOnce({ imageId: 503, imageUrl: '/c', imageType: 'ACTUAL' })
    mockedDeleteImage.mockResolvedValue(null)
    const front = new File(['a'], 'front.png', { type: 'image/png' })
    const back = new File(['b'], 'back.png', { type: 'image/png' })
    await reviewCard(user, [front])
    await user.click(screen.getByRole('button', { name: '사진·분실 정보 수정' }))
    await user.upload(screen.getByLabelText(/사진 추가/), back)
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('분석 서버에 연결하지 못했어요.')
    expect(mockedDeleteImage).toHaveBeenCalledWith(502)
    await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))
    await user.click(await screen.findByRole('button', { name: '이 내용으로 수색 시작' }))
    await screen.findByRole('link', { name: '등록한 수색카드 보기' })
    expect(mockedDeleteImage).toHaveBeenCalledOnce()
    expect(mockedUpload.mock.calls.map(([file]) => file)).toEqual([front, back, back])
    expect(mockedCreate).toHaveBeenCalledWith(
      expect.objectContaining({ imageIds: [501, 503], analysisId: 812 }),
    )
  })

  it('이미지 업로드 후 분석이 실패하면 업로드된 이미지를 정리한다', async () => {
    const user = userEvent.setup()
    mockedUpload.mockResolvedValue({
      imageId: 501,
      imageUrl: '/wallet.jpg',
      imageType: 'ACTUAL',
    })
    mockedAnalysis.mockRejectedValue(new Error('분석 서버에 연결하지 못했어요.'))
    mockedDeleteImage.mockResolvedValue(null)
    renderPage()

    await user.click(screen.getByRole('button', { name: '지갑' }))
    await user.type(screen.getByLabelText('물품명'), '남색 카드지갑')
    await user.type(screen.getByLabelText(/대표 색상/), '남색')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.upload(
      screen.getByLabelText(/사진 추가/),
      new File(['wallet'], 'wallet.png', { type: 'image/png' }),
    )
    await user.type(screen.getByLabelText('기억나는 특징'), '앞면에 은색 로고가 있어요')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.type(screen.getByLabelText('날짜'), '2026-08-17')
    await user.type(screen.getByLabelText('장소명'), '판교역')
    await user.type(screen.getByLabelText('주소'), '경기도 성남시 분당구 판교역로 160')
    await user.click(screen.getByRole('button', { name: '테스트 장소 선택' }))
    await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('분석 서버에 연결하지 못했어요.')
    expect(mockedDeleteImage).toHaveBeenCalledWith(501)
  })

  it('여러 이미지 중 일부 업로드가 실패하면 성공한 이미지만 정리한다', async () => {
    const user = userEvent.setup()
    mockedUpload
      .mockResolvedValueOnce({
        imageId: 501,
        imageUrl: '/wallet-front.jpg',
        imageType: 'ACTUAL',
      })
      .mockRejectedValueOnce(new Error('두 번째 사진을 올리지 못했어요.'))
    mockedDeleteImage.mockResolvedValue(null)
    renderPage()

    await user.click(screen.getByRole('button', { name: '지갑' }))
    await user.type(screen.getByLabelText('물품명'), '남색 카드지갑')
    await user.type(screen.getByLabelText(/대표 색상/), '남색')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.upload(screen.getByLabelText(/사진 추가/), [
      new File(['front'], 'wallet-front.png', { type: 'image/png' }),
      new File(['back'], 'wallet-back.png', { type: 'image/png' }),
    ])
    await user.type(screen.getByLabelText('기억나는 특징'), '모서리에 긁힌 자국이 있어요')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.type(screen.getByLabelText('날짜'), '2026-08-17')
    await user.type(screen.getByLabelText('장소명'), '판교역')
    await user.type(screen.getByLabelText('주소'), '경기도 성남시 분당구 판교역로 160')
    await user.click(screen.getByRole('button', { name: '테스트 장소 선택' }))
    await user.click(screen.getByRole('button', { name: '입력 내용 확인하기' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('두 번째 사진을 올리지 못했어요.')
    expect(mockedDeleteImage).toHaveBeenCalledTimes(1)
    expect(mockedDeleteImage).toHaveBeenCalledWith(501)
    expect(mockedAnalysis).not.toHaveBeenCalled()
  })

  it('특징과 사진 개수를 분석 API 계약에 맞게 검증한다', async () => {
    const user = userEvent.setup()
    renderPage()

    await user.click(screen.getByRole('button', { name: '지갑' }))
    await user.type(screen.getByLabelText('물품명'), '카드지갑')
    await user.type(screen.getByLabelText(/대표 색상/), '검정')
    await user.click(screen.getByRole('button', { name: '다음' }))
    await user.click(screen.getByRole('button', { name: '다음' }))

    expect(screen.getByRole('alert')).toHaveTextContent('기억나는 특징을 입력해 주세요.')

    await user.upload(
      screen.getByLabelText(/사진 추가/),
      Array.from(
        { length: 6 },
        (_, index) => new File(['image'], `wallet-${index}.png`, { type: 'image/png' }),
      ),
    )

    expect(screen.getByText('사진은 최대 5장까지 올릴 수 있어요.')).toBeInTheDocument()
    expect(screen.queryAllByRole('combobox')).toHaveLength(0)
  })
})

function renderPage() {
  const queryClient = new QueryClient()
  render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={['/search-cards/new']}>
        <NewSearchCardPage />
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return queryClient
}
