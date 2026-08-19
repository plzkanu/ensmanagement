# 정비원 이력 관리 시스템 (ENS Management)

수산이앤에스 정비원 이력·자격·스케줄 관리 웹앱입니다.  
로컬 HTML(`정비이력관리시스템_*.html`) + 휴대용 백업 JSON을 Next.js로 이전한 1차 버전입니다.

## 기술 스택

| 항목 | 선택 |
|------|------|
| 프레임워크 | Next.js 16 (App Router), React 19 |
| 스타일 | Tailwind CSS v4 |
| 인증 | HMAC 세션 쿠키 + bcrypt (`ens_session`) |
| DB | 로컬 파일 스토어 **또는** Supabase PostgreSQL |
| UI | 한국어, SOOSAN 네이비 브랜드 (`#004b87`) |

입찰·견적 시스템의 [UI/UX 가이드](../bidding/docs/UI-UX-가이드.md), [인프라 가이드](../bidding/docs/인프라-아키텍처-가이드.md) 패턴을 따릅니다.

## 주요 화면

- `/login` — 로그인
- `/dashboard` — 인력운영 현황 (KPI, 사업소, 로그)
- `/dashboard/workers` — 정비원 명부 (검색·필터)
- `/dashboard/projects` — O/H 일정 · 공사 요청
- `/dashboard/qualifications` — 자격 현황
- `/dashboard/approvals` — 승인함
- `/dashboard/admin/users` — 사용자 관리 (관리자)

## 로컬 실행

```bash
npm install
npm run seed:extract   # 백업 JSON → data/seed/app-data.json
cp .env.example .env.local   # AUTH_SECRET 설정
npm run dev
```

브라우저: http://localhost:3000

### 초기 계정

| 아이디 | 비밀번호 | 역할 |
|--------|----------|------|
| `admin` | `admin123` | 관리자 |
| `wolsong1` | `manager123` | 월성1 공무팀장 |

Supabase가 없으면 `data/runtime/`에 사용자·앱 데이터가 저장됩니다.

## 데이터 시드

원본 백업:

- `정비이력관리시스템_BACKUP_20260728_VER10.json`

```bash
npm run seed:extract
```

추출 결과 예: 정비원 477명, 자격 301건, 프로젝트 19건 등.

## Supabase (배포용)

1. Supabase 프로젝트 생성
2. SQL Editor에서 `supabase/migrations/` 순서대로 실행
3. `.env.local` / Replit Secrets에 설정:

```env
AUTH_SECRET=...
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
SUPABASE_SERVICE_ROLE_KEY=...
```

테이블 접두사 `ens_*`로 다른 앱과 충돌을 피합니다.

## 배포 (GitHub → Replit)

입찰 시스템과 동일:

```bash
git push origin master
# Replit Shell
git fetch origin master && git reset --hard origin/master && npm install && npm run build
# Deploy → Republish
```

## 원본 HTML과의 관계

| 원본 탭 | 웹 경로 |
|---------|---------|
| 대시보드 | `/dashboard` |
| 정비원 관리 | `/dashboard/workers` |
| 프로젝트 스케줄 관리 | `/dashboard/projects` |
| 자격관리 | `/dashboard/qualifications` |
| 승인함 | `/dashboard/approvals` |

## 구현된 기능

- 로그인 · 사업소 권한(관리자 / 공무팀장)
- 대시보드 투입등급×사업소 매트릭스 (드래그 이동, 설계인원 수정)
- 정비원 상세(어학·경력·자격·PQ) · 수정 · xlsx/CSV 가져오기·내보내기
- 자격 등록/수정/삭제 · 이력/만료 필터 · 인증서 인쇄 · CSV 내보내기
- O/H **간트 차트** · 공사 진행 현황 · 인력 배정(어학/경력/PQ 필터)
- 인력지원 요청 · 승인/반려
- 관리자: 사용자 CRUD · **백업/복원** · 시드 복원

## 디렉터리

```
src/
  app/           # 라우트 · API
  components/    # UI
  lib/           # 인증 · 스토어 · 타입
data/
  seed/          # 백업에서 추출한 시드
  runtime/       # 로컬 런타임 (gitignore)
supabase/migrations/
scripts/extract-seed.mjs
```
