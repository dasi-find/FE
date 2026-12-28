import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it } from 'vitest'

import { GuidePage } from './GuidePage'

function renderGuide(path = '/guide', from?: string) {
  render(
    <MemoryRouter initialEntries={[{ pathname: path, state: { from } }]}>
      <Routes>
        <Route path="/guide" element={<GuidePage />} />
      </Routes>
    </MemoryRouter>,
  )
}

describe('이용 안내', () => {
  it('로그인 전에도 수색 절차와 경찰민원24를 확인한다', () => {
    renderGuide()
    expect(screen.getByText(/사진 없이/)).toBeInTheDocument()
    expect(screen.getByText(/소유권/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /경찰민원24/ })).toHaveAttribute(
      'href',
      'https://minwon24.police.go.kr/cvlcpt/cvlcptGdInfo.do?cvlcptId=MW-201',
    )
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute('href', '/')
    expect(
      screen.queryByRole('link', { name: /이용약관|개인정보 처리방침/ }),
    ).not.toBeInTheDocument()
  })

  it('내 정보에서 들어오면 내 정보로 돌아간다', () => {
    renderGuide('/guide', '/profile')
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute('href', '/profile')
  })

  it('외부 주소는 복귀 경로로 사용하지 않는다', () => {
    renderGuide('/guide', 'https://example.org')
    expect(screen.getByRole('link', { name: '이전 화면' })).toHaveAttribute('href', '/')
  })
})
