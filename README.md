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

입찰·견적 시스템의 UI/UX·인프라 패턴을 따릅니다.  
본 저장소 문서는 [docs/인프라-아키텍처-가이드.md](./docs/인프라-아키텍처-가이드.md)를 참고하세요.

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

## 데이터 시드

원본 백업:

- `정비이력관리시스템_BACKUP_20260728_VER10.json`

```bash
npm run seed:extract
```

추출 결과 예: 정비원 477명, 자격 301건, 프로젝트 19건 등.

## Supabase (로컬·배포)

입찰 시스템과 **동일 Supabase 프로젝트**를 쓰며, 테이블은 `ensmgmt_*` 접두사로 분리합니다.

### 1회 설정

1. `.env.local`에 URL / Service Role / `AUTH_SECRET` / (필요 시) `SUPABASE_SSL_VERIFY=0`
2. [Supabase SQL Editor](https://supabase.com/dashboard)에서 `supabase/apply-all-migrations.sql` 실행
3. 로컬 데이터 이관:

```bash
npm run migrate:supabase
```

4. `npm run dev` → `hskim` / `hskim123` 로그인

이후 앱 데이터는 `ensmgmt_app_snapshots`(label=`default`)에 저장되고, 로컬 `data/runtime/`에는 캐시 복사본이 남습니다.

상세: [docs/인프라-아키텍처-가이드.md](./docs/인프라-아키텍처-가이드.md)

## 배포 (GitHub → Replit)

상세 절차·Secrets·장애 대응: [docs/배포-가이드.md](./docs/배포-가이드.md)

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
docs/
  인프라-아키텍처-가이드.md
  배포-가이드.md
supabase/migrations/
scripts/extract-seed.mjs
```
