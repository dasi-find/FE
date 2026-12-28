import { ArrowUpRight, ChevronLeft } from 'lucide-react'
import { useLocation } from 'react-router-dom'

import { BackLink } from '../app/router/BackLink'
import '../styles/guide.css'

export function GuidePage() {
  const { state } = useLocation()
  const origin = state?.from === '/profile' ? '/profile' : '/'

  return (
    <main className="guide-shell">
      <section className="guide-screen">
        <header className="guide-header">
          <BackLink to={origin} aria-label="이전 화면">
            <ChevronLeft size={27} aria-hidden="true" />
          </BackLink>
          <h1>이용 안내</h1>
        </header>
        <Instructions />
      </section>
    </main>
  )
}

function Instructions() {
  return (
    <div className="guide-content">
      <h2>
        수색카드 한 장으로
        <br />새 습득물까지 비교해요
      </h2>
      <ol className="guide-steps">
        <li>
          <h3>기억나는 특징을 적어 주세요</h3>
          <p>
            사진 없이도 시작할 수 있어요. 사진은 카드에 보관하고, 현재는 입력한 글을 분석해요.
            물건의 색상과 특징, 분실 시점과 장소를 입력하고 AI가 정리한 내용을 확인해 주세요.
          </p>
        </li>
        <li>
          <h3>비슷한 후보를 확인하세요</h3>
          <p>
            기본 30일 동안 공개 습득물과 비교해요. 후보 상세에서 비슷한 점과 다른 점을 살펴보세요.
            알림을 기다리는 동안에도 내 수색에서 후보를 볼 수 있어요.
          </p>
        </li>
        <li>
          <h3>방문 전 보관기관에 문의하세요</h3>
          <p>
            적합도는 유사성을 보여주는 참고 점수예요. 관리번호를 확인한 뒤 보관기관에 연락하세요.
            소유권과 반환 여부는 보관기관에서 최종 확인해요.
          </p>
        </li>
      </ol>
      <div className="guide-note">
        <strong>경찰민원24와 어떻게 다른가요?</strong>
        Refind는 공개 자료에서 확인할 후보를 추천해요. 수색카드 등록과 별도로 공식 분실 신고와
        습득물 검색은 경찰민원24에서 할 수 있어요.
        <a
          href="https://minwon24.police.go.kr/cvlcpt/cvlcptGdInfo.do?cvlcptId=MW-201"
          target="_blank"
          rel="noreferrer"
        >
          경찰민원24 습득물 검색 <ArrowUpRight aria-hidden="true" size={17} />
        </a>
      </div>
    </div>
  )
}
