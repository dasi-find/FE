# Refind Frontend

Refind의 사용자 웹 서비스입니다.

## 기술 스택

- React
- Vite
- TypeScript
- React Router
- TanStack Query
- Axios
- React Hook Form, Zod
- Vitest, Testing Library

## 개발 환경

- Node.js 22
- npm

Node Version Manager를 사용하는 경우 저장소의 `.nvmrc`로 Node.js 버전을 맞출 수 있습니다.

```bash
nvm use
```

## 실행 방법

```bash
npm install
cp .env.example .env.local
npm run dev
```

기본 개발 서버는 `http://localhost:5173`에서 실행됩니다.

## 환경변수

| 이름                     | 설명                   | 로컬 예시                   |
| ------------------------ | ---------------------- | --------------------------- |
| `VITE_API_BASE_URL`      | Backend API Base URL   | `http://localhost:8080/api` |
| `VITE_KAKAO_MAP_APP_KEY` | 카카오맵 JavaScript 키 | 카카오 Developers 앱 키     |

실제 환경변수는 `.env.local`에 작성하고 Git에 커밋하지 않습니다.

## 수색카드 사진과 AI 제안

- 사진을 첨부하면 **AI 사진 분석에 동의해요**가 표시됩니다. 기본은 미동의입니다. 사진을 변경하면 다시 선택해야 합니다. 미동의 시 입력한 글로만 제안을 받고 사진은 저장할 때 카드에 첨부합니다. 카드 상세에서 동의 상태를 확인하고 수정 화면에서 철회할 수 있습니다.
- 등록·수정 모두 입력값을 유지하고 원하는 항목만 **적용**하거나 **되돌리기**로 복원합니다. 수정 화면의 **AI 제안 확인**은 카드를 변경하지 않습니다. **변경사항 저장**을 눌러야 반영됩니다. 현재 등록 전 제안은 입력한 글을 기준으로 합니다.
- 사진 사용 범위는 \`photoAnalysisConsent\`로 전달합니다. 미동의 사진이 있거나 기존 사진을 삭제할 때 서버가 \`photoAnalysisConsentSupported\`를 반환하지 않으면 저장을 중단합니다. 수정 시 처음 확인한 \`analysis.analysisId\`를 \`expectedAnalysisId\`로 전달해 다른 기기에서 변경한 동의를 덮어쓰지 않습니다. [서버 연동 규칙](https://github.com/dasi-find/BE/blob/develop/docs/integration/ai-analysis-api.md)을 참고하세요.

## 수색카드 직접 입력과 비교 상태

- 등록 화면에서 **분석 없이 직접 확인**, 수정 화면에서 **분석 없이 저장**을 선택할 수 있습니다. 분석 요청이 실패해도 입력 내용과 이미 업로드한 사진은 유지합니다.
- 직접 입력은 `POST /api/v1/search-card-analyses/manual`에서 받은 `analysisId`로 기존 등록·수정 API를 호출합니다. `manual-v1`은 사용자가 입력한 내용입니다. 저장 후 후보 비교는 계속 진행됩니다.
- 등록 응답을 받지 못하면 같은 요청으로만 재시도합니다. 서버가 중복 등록을 알리면 **내 수색카드**에서 저장 여부를 확인합니다.
- `matchingStatus`로 대기·진행·실패·완료·후보 없음·수색 종료·상태 미확인을 구분합니다. 자동 확인 시간이 지나도 진행 중인 카드를 후보 없음으로 바꾸지 않습니다. 카드 상세나 후보 목록을 다시 열면 진행 중인 비교를 다시 확인합니다.
- [백엔드 비교 상태 및 복구 절차](https://github.com/dasi-find/BE/blob/develop/docs/integration/matching-recovery.md)에서 상태별 조건을 확인할 수 있습니다.

## 후보 알림 링크

앱 알림과 이메일은 같은 `/candidates/{candidateId}` 주소를 사용합니다. 로그인 후 원래 주소에서 후보를 다시 확인합니다.

- 보관이 종료되었거나 수색카드·습득물 정보가 바뀌었으면 이전 점수와 사진을 숨기고 **최신 후보 보기**를 제공합니다.
- 후보나 카드가 삭제되었거나 현재 계정으로 열 수 없으면 **내 수색카드 보기**로 안내합니다. 서버가 본인 수색카드 번호를 확인했을 때만 해당 카드로 연결합니다.
- 일시적인 통신 오류는 다시 시도할 수 있습니다. [후보 상태 조회 API](https://github.com/dasi-find/BE/blob/develop/docs/integration/candidate-api.md#후보-알림-링크)는 유효한 후보를 열 때 호출하지 않습니다.

## 회원 탈퇴

**내 정보 → 회원 탈퇴**에서 삭제 범위와 복구 불가 안내를 확인하고, 현재 비밀번호를 입력한 뒤 동의해야 제출할 수 있습니다. 계정과 연결된 수색카드, 후보, 알림을 삭제하며 첨부 사진은 서버에서 순차적으로 삭제합니다.

- 인증된 요청은 `POST /api/v1/users/me/withdrawal`로 보내며 본문은 현재 비밀번호인 `password`와 `confirmed: true`만 포함합니다. 비밀번호는 브라우저 저장소와 React Query 캐시에 저장하지 않습니다.
- `COMMON2001` 성공 시 메모리의 세션과 쿼리 캐시를 비우고 시작 화면으로 돌아갑니다. BroadcastChannel을 지원하는 브라우저에서는 같은 계정으로 열린 다른 탭에도 탈퇴를 알립니다.
- 비밀번호 오류 `USER4001` 또는 횟수 제한 `COMMON4291`은 입력 화면에서 안내합니다. 401이면 재로그인으로 이동하고 탈퇴 요청을 자동 재전송하지 않습니다.

## Vercel 배포

운영 배포는 Vercel에서 아래와 같이 설정합니다.

| 항목              | 값                            |
| ----------------- | ----------------------------- |
| Production Branch | `main`                        |
| Framework Preset  | `Vite`                        |
| Root Directory    | `./`                          |
| Install Command   | `npm install`                 |
| Build Command     | `npm run build`               |
| Output Directory  | `dist`                        |
| 운영 도메인       | `https://dasifind.vercel.app` |
| Backend API URL   | `/api`                        |
| API Proxy Target  | CloudFront HTTPS 배포         |

Vercel의 Production 환경변수에는 카카오맵 키만 등록합니다.

```text
VITE_KAKAO_MAP_APP_KEY=카카오_JavaScript_키
```

Production과 Preview 빌드의 API Base URL은 `/api`로 고정됩니다.
`VITE_API_BASE_URL`은 로컬 개발 서버를 연결할 때만 사용합니다.

로컬 `.env` 파일은 Vercel에 자동 반영되지 않습니다. Vercel 환경변수를 변경하면
새 배포를 실행해야 합니다.

`vercel.json`은 `/api/:path*` 요청을 CloudFront HTTPS 배포로 전달합니다. 브라우저는
Vercel의 동일 출처 `/api`만 호출하며, CloudFront가 백엔드 오리진 연결을 담당합니다.
API rewrite는 React Router의 SPA fallback보다 먼저 적용합니다.

## 명령어

```bash
npm run dev          # 개발 서버
npm run build        # 타입 검사 및 배포 빌드
npm run lint         # ESLint
npm run format       # Prettier 자동 포맷
npm run format:check # Prettier 포맷 검사
npm run test         # 테스트 1회 실행
npm run test:watch   # 테스트 Watch 모드
npm run preview      # 배포 빌드 미리보기
```

## 디렉터리 구조

```text
src/
├── api/          # API Client 및 요청 함수
├── app/          # Router, Provider 등 앱 초기 구성
├── assets/       # 이미지, 폰트 등 정적 파일
├── components/   # 공통 UI 컴포넌트
├── features/     # 기능 단위 코드
├── hooks/        # 공통 React Hook
├── pages/        # Route 단위 페이지
├── styles/       # 전역 스타일
├── test/         # 테스트 공통 설정
└── types/        # 공통 TypeScript 타입
```

빈 디렉터리는 필요한 기능을 구현할 때 생성합니다.

## Git Flow

모든 작업은 Issue 생성 후 `develop`에서 작업 브랜치를 생성해 진행합니다.

```text
feat/{Issue 번호}-{작업 내용} → develop → main → Vercel Production
```

작업 브랜치가 `develop`에 병합되고 필수 FE CI가 성공하면 검증된 커밋이
`main`에 자동으로 반영됩니다. Vercel은 `main` 변경을 `dasifind.vercel.app` 운영 환경에
자동 배포합니다. CI가 실패하거나 두 브랜치가 분기되면 운영 반영은 중단됩니다.

자세한 규칙은 Organization의 `.github/CONVENTION.md`를 확인해 주세요.
