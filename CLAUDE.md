# wewant — 춘천시 위원회·위원 통합관리 시스템

춘천시청 각 부서 담당자가 엑셀로 따로 관리하던 위원회·위원 정보를 하나의 DB로 통합 관리하는 웹 시스템. 현재는 **프로토타입**이며 모든 데이터는 가상이다.

## 먼저 읽을 문서
- `docs/운영매뉴얼.md` — 서버·새 PC 설치(`docker compose up -d --build`), 백업·복원, 잠금 해제
- `docs/설치안내.md`(운영용·개발용 설치), `docs/시스템소개서.md`(소개), `docs/사용설명서.md`(총괄·부서담당자별 사용법) — **화면·기능을 바꾸면 사용설명서도 함께 고친다**
- `docs/개발계획.md` — 기술스택, 권한 설계, 단계별 진행 순서와 완료 기준
- `docs/데이터모델.md` — 테이블·필드·계산 규칙. **원본 자료와 다르면 이 문서가 우선**
- 원본 자료: `테이블 설명.txt`, `필드변수 설명.txt`, `테이블 및 필드명(예시데이터 포함).xlsx`

## 기술스택 (버전 고정)
- Next.js 16 (App Router, TypeScript, Server Actions) — 요청 가로채기 파일은 `middleware.ts`가 아니라 `proxy.ts`
- PostgreSQL (Docker Compose)
- Prisma ORM **7** — `prisma@7`, `@prisma/client@7`로 설치. `@latest`는 8 RC가 설치되므로 쓰지 않는다
- Better Auth (아이디+비밀번호, DB 세션). Auth.js/NextAuth는 쓰지 않는다
- Tailwind CSS + shadcn/ui, TanStack Table, Recharts(3.10.1, react-is 19.3.0과 함께), ExcelJS, Zod
- Vitest(규칙 계산), Playwright(권한 시나리오)

라이브러리 설정 방법이 확실하지 않으면 추측하지 말고 해당 버전의 공식 문서를 확인한다.

## 작업 방식
- **한 번에 한 단계만** 진행한다. `docs/개발계획.md`의 단계 순서를 따르고, 완료 기준을 통과하기 전에는 다음 단계로 넘어가지 않는다.
- 코드를 쓰기 전에 만들거나 바꿀 파일 목록과 접근 방법을 먼저 설명하고 확인을 받는다.
- 단계마다 브랜치를 만들고, 완료 기준을 통과하면 커밋한다.
- 사용자는 전문 개발자가 아니다. 설명은 한국어로, 실행할 명령은 그대로 복사해 쓸 수 있게 적는다.

## 반드시 지킬 규칙
1. **권한 검사는 서버에서 한다.** 모든 Server Action과 Route Handler는 `src/lib/permissions.ts`의 함수를 거친다. 화면에서 버튼을 숨기는 것만으로는 안 된다.
2. **편집 권한 기준은 위원회의 `mng_user_id` 한 사람**이다. 같은 부서 동료라도 편집할 수 없다. 총괄(r01)은 전체 가능.
3. **삭제와 비활성화를 구분한다.** 실제로 있었던 기록은 비활성화·해촉으로 남기고, 단순 잘못 입력만 삭제(행 삭제 + 변경 이력)한다. 삭제 가능 조건은 `docs/데이터모델.md` "삭제와 비활성화"(위촉은 가장 최근 건만, 위원회는 위촉 기록이 없을 때만)를 따른다.
4. **스키마 변경은 Prisma 마이그레이션으로만** 하고, 바꿀 때 `docs/데이터모델.md`도 함께 고친다.
5. **TB_Pos 행은 위촉 건이 참조 중이면 수정하지 않는다.** 소속직위 변경은 위촉 건의 `pos_id` 교체로 처리한다(데이터모델 "직위 변경 규칙").
6. **중복위촉은 차단하지 않고 경고만** 한다. 카운트는 위촉직만, 당연직은 제외.
7. 임기만료 예정일 기본값은 `위촉일 + 임기년수 − 1일`.
8. 임기·연임·중복위촉·권한 로직은 순수 함수로 분리하고 **테스트를 먼저** 작성한다. 이후 작업에서 이 테스트가 깨지면 멈추고 알린다.
9. 생성·수정·삭제·엑셀 내보내기는 TB_AuditLog에 기록한다.
10. DB 테이블·필드 이름은 데이터모델 문서의 표기(`TB_Comm`, `comm_id` 등)를 유지한다. UI 문구는 모두 한국어.
11. 비밀번호·DB 접속정보는 `.env`에만 두고 커밋하지 않는다.
12. 실제 개인정보를 넣지 않는다. 시드와 테스트는 가상 데이터만 사용한다.

## 현재 진행 상태
- [x] 0단계 준비 (문서, CLAUDE.md)
- [x] 1단계 프로젝트 뼈대와 DB
- [x] 2단계 로그인과 권한 골격
- [x] 3단계 기준정보 관리 (총괄 전용)
- [x] 4단계 위원회 관리
- [x] 5단계 인물·소속직위·위촉 (핵심)
- [x] 6단계 중복위촉 조회와 경고
- [x] 7단계 열람 요청·승인
- [x] 8단계 필터와 엑셀 내보내기
- [x] 9단계 홈 대시보드와 만료 알림
- [x] 10단계 통계
- [x] 11단계 사용자정보 탭
- [x] 12단계 기존 엑셀 일괄 가져오기
- [x] 13단계 점검과 배포

## 구현 메모 (1단계에서 확정)
- Prisma 생성 코드는 `src/generated/prisma`(커밋 안 함). 가져오기: `@/generated/prisma/client`, 선택값은 `@/generated/prisma/enums`
- 앱에서 DB는 `src/lib/db.ts`의 `prisma`만 쓴다(서버 전용)
- 선택값은 코드에서 영문(`GUKSO`), DB에는 한글(`국소`). 한글 표기 변환은 `src/lib/enum-labels.ts`
- 고유코드 자동 채번은 DB 시퀀스(`tb_dept_seq` 등) — 첫 마이그레이션 SQL에 직접 추가함
- Prisma 7은 시드를 자동 실행하지 않는다 → `npm run db:seed`
- 시청 내부망 운영 전제라 외부 웹폰트(Google Fonts)를 쓰지 않는다. shadcn 설치·추가 시 `next/font/google`이 다시 들어오면 제거한다

## 구현 메모 (2단계에서 확정)
- 인증: Better Auth 1.7.22 (`src/lib/auth.ts`). TB_User가 사용자 테이블을 겸하며, Prisma 필드명만 `id`(DB 컬럼은 `user_id`)
- 화면·서버 동작은 `src/lib/permissions.ts`의 `requireUser()` / `requireAdmin()` / `assertPermission()`을 쓴다. 판정 규칙은 `src/lib/rules/permission-rules.ts`(순수 함수, 테스트 있음)
- `src/proxy.ts`는 로그인 쿠키 유무만 보는 1차 확인. 진짜 확인은 `requireUser()`
- 로그인 화면 서버 액션만 권한 확인 예외(로그인 전이므로)
- Better Auth HTTP 주소는 로그인·로그아웃·세션·비밀번호 변경만 열려 있다(`disabledPaths`). 사용자 정보 변경은 앱의 서버 액션이 권한 확인 후 Prisma로 처리
- Next.js `cacheComponents`는 끔(모든 화면이 로그인 사용자별)
- shadcn/ui 4.23.0 (radix, `components.json`). Vitest는 4 (Better Auth와의 의존성 충돌 때문)

## 공통 화면 패턴 (3단계에서 확정 — 4단계 이후 그대로 재사용)
- 화면 구성: `page.tsx`(서버: 권한 확인 → DB 조회 → 표 데이터로 변환) + `xxx-table.tsx`(클라이언트: 열 정의·대화상자) + `actions.ts`(서버 동작)
- 목록: `src/components/data-table/data-table.tsx` (TanStack Table **v9** — `useTable`, `tableFeatures`. v8 문법 `useReactTable`을 쓰지 않는다). 선택 필터 열에는 `filterFn: "equalsString"`
- 등록·수정: `FormDialog` + `FormField`/`SelectField`/`FieldError`. 확인: `ConfirmDialog`. 상태: `StatusBadge`
- 서버 동작은 `ActionResult`(`src/lib/action-result.ts`)를 돌려준다. 입력 검사는 Zod 스키마(`src/lib/validation/`)를 화면과 서버가 공유
- 관리자 서버 동작은 본문이 `return adminAction(...)`으로 시작해야 한다(`src/lib/admin-actions.test.ts`가 검사). 관리자 화면은 `requireAdminPage()`
- 변경은 트랜잭션 안에서 `writeAudit()`로 이력을 남긴다. 비활성화는 action `삭제`, 다시 활성화는 `수정`으로 기록
- 스키마를 바꾼 뒤에는 개발 서버를 다시 시작한다(실행 중인 서버가 예전 Prisma 연결을 붙잡고 있음)
- 패키지 설치 후나 공통 부품(DataTable 등)을 바꾼 뒤 화면에 "Hydration failed"가 나오면 개발 서버가 예전 컴파일을 쥐고 있는 것이다 → 개발 서버를 다시 시작한다(10단계에서 겪음)
- 개발 서버가 켜진 채로 브랜치를 바꾸거나 합치면(git switch·merge) 예전 파일이 잠깐 컴파일되어 `.next` 캐시에 남을 수 있다. 다시 시작해도 예전 화면(예: 색이 흑백으로 돌아감)이면 **개발 서버를 끄고 `.next` 폴더를 지운 뒤 다시 켠다**(빌드 결과라 지워도 저절로 다시 만들어진다, 디자인 리뉴얼 합친 뒤 겪음)
- 로그인 사용자용 서버 동작은 `return userAction(...)`으로 시작하고, 본문에서 대상별 판정(`checkCommUpdate`, `assertPermission` 등)을 반드시 부른다. `src/lib/server-actions.test.ts`가 src/app의 모든 서버 동작을 검사한다(예외: 로그인)
- 권한이 없는 대상의 상세 값은 화면(클라이언트)으로 보내지 않는다. 목록 행에는 기본 정보만, 수정용 값은 편집 권한이 있을 때만 싣는다

## 구현 메모 (4단계에서 확정)
- 위원회 승인: 부서 계정 등록 → 승인 대기, 총괄 승인 후 집계 포함. 총괄은 사유를 적어 **반려**할 수 있고(`rejectComm`), 담당자가 고쳐 **승인 다시 요청**(`resubmitComm`). 승인·반려 창은 `committees/approval-dialogs.tsx`(목록·상세·홈 공용) **모든 집계(통계·중복위촉·홈 요약)는 `isCountedComm` / `COUNTED_COMM_WHERE`(활성+승인)만 센다**
- 위원회 권한 판정은 `getCommAccess(commId)`(상세 화면)와 `checkCommCreate`/`checkCommUpdate`(서버 동작)
- 목록 표 `hiddenColumns`: 필터에만 쓰고 화면에 숨길 열

## 구현 메모 (5단계에서 확정)
- 위촉 흐름별 날짜 처리는 `docs/데이터모델.md` "위촉 업무 흐름" 표가 기준. 계산은 `term.ts`(resolveExpireDue, nextTermDates, positionChangeDates, dDay), 규칙은 `appoint-rules.ts`
- **연임횟수 = 연속된 임기의 연임 수**: 가장 최근 신규(보궐) 위촉 이후의 "연임" 건만 센다. 공백 후 신규 위촉되면 0회로 초기화. 사용자 확인 예시 2가지가 테스트에 있다
- 경고 후 저장: 서버 동작이 `needsConfirm(warnings)`를 돌려주면 화면이 `confirm_warnings=Y`를 붙여 다시 보낸다(`FormDialog`가 자동 처리, 신규 위촉 대화상자는 직접 처리)
- 위촉·인물 서버 동작: `src/app/(main)/committees/[commId]/appoint-actions.ts`, `person-actions.ts`. 검색류는 `const user = await requireUser()`로 시작
- 명부 행에는 편집 권한이 있을 때만 인물·소속직위 편집용 값을 싣는다
- 데이터가 있는 테이블에 필수 칸·고유 제약을 추가하면 `migrate dev`가 확인 질문으로 멈춘다 → `prisma migrate diff --from-config-datasource --to-schema prisma/schema.prisma --script`로 SQL을 만들어 마이그레이션 폴더에 넣고 `migrate dev`로 적용

## 구현 메모 (6단계에서 확정)
- 중복위촉 규칙은 `src/lib/rules/duplicate-rules.ts`(순수 함수, 테스트 있음), DB 조회는 `src/lib/duplicates.ts`(`getDupSummaries`, `getActiveAppointRows`, `currentAppointedCount`)
- 위촉직 건수 = 재임 중 위촉직이 있는 집계 대상 위원회(활성+승인) 수. 당연직·해촉·승인 대기·비활성 제외, 인물은 `person_id`로 구분
- 경고 아이콘은 `src/components/dup-warning-icon.tsx`. 명부·신규 위촉 인물 검색·중복위촉 조회 화면에서 쓴다. 아이콘 정보에는 위원회명만 담는다
- 신규 위촉 경고는 `createAppoint`의 경고 목록(정원 초과와 함께)에 들어가고, 확인 후 저장되면 이력의 `warnings`에 남는다
- 조회 화면은 `/committees/duplicates` (GET 검색, 서버 동작 없음) — 인물마다 "집계되는 위촉직"(위)과 "집계되지 않는 건"(아래, 제외 사유)을 나눠 보여 준다. 칸: 위원회·소관부서·담당자·담당자 내선·위촉유형(직위·임기는 보여 주지 않음). **성명은 정확히 일치할 때만 찾는다**(부분 검색 금지). 볼 권한이 없는 위원회에는 열람 상태와 [열람 요청](상세 `#access-request`로, 요청 창이 바로 열림)
- shadcn 컴포넌트는 `cn`을 `"cn"` 패키지에서 가져온다(기존 파일과 같게 유지)

## 구현 메모 (7단계에서 확정)
- 열람 규칙은 `src/lib/rules/access-rules.ts`(viewUntilDate, accessStatus, requestBlockReason), 요청·처리 권한은 `permission-rules.ts`의 `canRequestAccess` / `canDecideAccess`
- 서버 동작은 `src/app/(main)/committees/[commId]/access-actions.ts`(requestAccess, decideAccess). 처리는 대기 상태일 때만 `updateMany`로 바꿔 중복 처리를 막는다
- `getCommAccess()`가 본인 요청 상태(`myAccess`)를 함께 돌려준다. 열람 중(편집 불가)이면 상세 화면에 읽기 전용 안내
- 위원회 목록의 위원회명은 항상 상세 링크(권한이 없으면 상세 화면에서 열람 요청)
- 홈의 열람 요청 처리함은 `src/app/(main)/access-inbox.tsx`. 9단계 대시보드는 이 화면에 덧붙인다

## 구현 메모 (8단계에서 확정)
- 위원 조회 `/members` + 엑셀 `/members/export`(Route Handler). 데이터는 `src/lib/members.ts`의 `loadMemberRows(user)` — 열람 가능 위원회만(`viewableComms`)
- 필터는 주소 조건 → `parseMemberFilter` → `filterMembers`(`src/lib/rules/member-filter.ts`, 테스트 있음). 화면과 엑셀이 같은 함수를 써서 건수가 같다. 화면 표에는 따로 검색칸을 두지 않는다(`DataTable searchable={false}`)
- Route Handler는 첫 문장이 `const user = await requireUser(`여야 한다(`server-actions.test.ts`가 검사, `api/auth` 제외)
- 내보내기 이력은 `writeAudit({ action: EXPORT, detail: {...} })` — 조건과 행 수를 그대로 남긴다

## 구현 메모 (9단계에서 확정)
- (2026-12-02 개편) 홈 = 중요한 순서로 ① **처리할 일**(`todo-panel.tsx`: 위원회 승인 요청·열람 요청·반려된 내 등록을 탭으로, 없으면 한 줄로 접힘, `/#access-inbox` 등으로 들어오면 그 탭) ② **임기만료 예정**(`expiry-alerts.tsx`: 지남·7일·8~30일·31~60일 구간 칸, 누르면 그 구간만) + **내 열람 요청**(`access-inbox.tsx`의 MyRequests) ③ **내 담당 위원회**(`home-summary.tsx`: 머리에 위원회 수·재임 위원·올해 회의 합계, 위원회마다 한 줄 — 정원·성별·공무원/민간·올해 회의, 0회 경고). 맨 위 숫자 카드 줄은 없앴다(같은 숫자를 두 번 보여 주지 않음). 데이터는 `src/lib/dashboard.ts`의 `loadDashboard(user)`, 규칙 `expiryLevelCounts`·`yearMeetingStat`
- 알림 규칙 `expiryAlerts`(0~60일 + 만료일 지남, 7·30일 강조), 비율 `memberRatios`는 `src/lib/rules/dashboard-rules.ts`(테스트 있음)
- 상단 알림(`src/lib/notifications.ts`)과 홈: 총괄에게는 **승인 대기 위원회**(`loadPendingComms`, 활성+미승인)도 보여 준다. 알림 종류 APPROVAL·REJECTED·ACCESS(처리할 열람 요청)·ACCESS_OK/ACCESS_NO(내 열람 요청 결과, 처리 후 7일)·EXPIRY·OVERDUE
- 상단 바는 화면을 옮겨도 다시 그려지지 않으므로 알림은 `/api/notifications`(JSON)를 화면 이동·창 다시 보기·1분마다 다시 불러온다(`top-bar.tsx` useLiveNotifications). 이 자동 요청은 `requireUser({ touch: false })`로 **마지막 사용 시각을 갱신하지 않는다** — 30분 미사용 로그아웃이 미뤄지지 않게. 자동 요청은 **로그인 화면으로 가라는 응답을 따라가지 않는다**(`redirect: "manual"` — 따라가면 로그인 화면이 만료 세션을 먼저 지워 "30분 미사용" 안내가 사라짐, e2e가 가끔 실패하던 원인). 링크 미리 불러오기(prefetch) 요청도 사용 시각을 바꾸거나 세션을 지우지 않는다(`permissions.ts` isPrefetch)
- 홈 막대 그림은 CSS로 그린다. Recharts는 10단계 통계에서 설치
- (2026-11-30 변경) 홈 구성 요약은 **본인 담당 위원회만, 합계 없음**(총괄도 같음). 임기만료 알림은 그대로(총괄은 전체). 그래프 색은 `src/lib/chart-colors.ts`(남 파랑·여 빨강·공무원 초록·민간 주황)를 홈·통계가 함께 쓴다

## 구현 메모 (10단계에서 확정)
- 통계 화면 `/stats?dept=부서코드`(없으면 전체). 집계 규칙 `src/lib/rules/stats-rules.ts`(만 나이·연령대·범위·집계, 테스트 있음), 조회 `src/lib/stats.ts`
- 차트는 `stats-charts.tsx`(Recharts, 클라이언트). 각 차트 아래에 같은 숫자 표를 둔다(접근성·대조용). 애니메이션은 끔
- (2026-12-02) 통계에 **중복위촉 인원**(위촉직 4개 이상 재임 중, 시 전체로 세고 범위 위원회에 위촉직이 있는 사람만, 숫자만) 카드와 **회의 개최 실적 점검**(`stats/meeting-performance.tsx`, 연도·횟수 바꾸면 즉시 재계산) 추가. 규칙 `lowMeetingComms`·`meetingYears`·`multiAppointedPersons`(stats-rules, 테스트 있음), 조회 `loadMeetingAndDupStats`
- Recharts는 React 19에서 `react-is`가 같은 주 버전이어야 하므로 `react-is@19.3.0`을 함께 고정 설치

## 구현 메모 (11단계에서 확정)
- 사용자 상세 `/users/[userId]`는 `requireUser()` 후 `if (!canViewUser(user, userId)) redirect("/forbidden")`(구조 검사 테스트가 확인). 데이터는 `src/lib/user-info.ts`
- `/me`와 상세가 화면 조각 `src/app/(main)/users/user-info-sections.tsx`를 함께 쓴다. 사용자 관리 표의 이름은 상세로 링크

## 구현 메모 (12단계에서 확정)
- 화면 `/committees/[commId]/import`(담당자·총괄, 활성 위원회). 양식 `.../import/template`(Route Handler), 서버 동작 `.../import/actions.ts`(previewImport, confirmImport)
- 검사 규칙 `src/lib/rules/import-rules.ts`(parseImportRow, validateImport, cellDate — 테스트 있음). 엑셀 읽기·DB 상황·반영은 `src/lib/import-roster.ts`
- 서버 동작의 대상별 권한 판정(`assertPermission`)은 도우미 함수가 아니라 **각 서버 동작 본문**에 있어야 한다(구조 검사 테스트가 확인 — 12단계에서 걸려서 고침)
- 확정은 파일을 다시 검사하고 `expected_count`(미리보기의 정상+경고 행 수)와 다르면 거부

## 구현 메모 (13단계에서 확정)
- **DB 연결은 반드시 `src/lib/db-adapter.ts`의 `pgAdapter()`로 만든다**(연결 시간대 UTC 고정). DB 서버 시간대가 Asia/Seoul이라 그냥 `new PrismaPg()`를 쓰면 시각이 9시간 어긋난다
- 계정 잠금: `src/lib/auth.ts`의 `hooks`(before: 잠김 거부, after: 실패 횟수·잠금). 규칙 `rules/login-rules.ts`. 해제는 `admin/users`의 `unlockUser`, 비상 `npm run user:unlock -- 아이디`
- 세션 만료: `permissions.ts`의 `checkSession`이 `rules/session-rules.ts`로 판정(30분 미사용·8시간). Better Auth 자체 연장은 끔(updateAge = expiresIn)
- 운영: `Dockerfile`(runner·tools) + `docker-compose.yml`(db·migrate·app·backup, tools는 profile). 개발은 `npm run db:up`(DB만). 운영 첫 시드는 `SEED_MODE=base SEED_ONLY_IF_EMPTY=true`
- **포트: 운영(Docker) 3000번, 개발 서버 3001번(`npm run dev`), Playwright 3100번** — 셋을 함께 켤 수 있다. 개발 서버의 로그인 주소는 `.env.development`(`BETTER_AUTH_URL=http://localhost:3001`, 비밀값 없음·커밋함, 개발 모드에서만 읽힘). 운영의 `BETTER_AUTH_URL`은 `.env`(3000). 같은 폴더에서 개발 서버를 두 개 띄우지 않는다(`.next`를 함께 써서 엉킴)
- `next.config.ts`: `output: "standalone"`, `distDir`는 `NEXT_DIST_DIR`(Playwright는 `.next-e2e`)
- Playwright: `npm run e2e` — 테스트 전용 DB `wewant_e2e`를 매번 지우고 다시 만든 뒤(이름 확인 후) 포트 3100에서 실행. Prisma는 AI가 `migrate reset`을 실행하면 막으므로 `drop database` + `migrate deploy`로 한다
- 백업 스크립트 `scripts/backup.sh`·`backup-loop.sh`·`restore.sh`는 LF 줄바꿈 유지(`.gitattributes`)
- **설치 꾸러미** `kit/`: `꾸러미만들기.ps1`(이미지·.env·최신 백업 `wewant_YYYYMMDD_HHMM.dump`를 `C:\wewant-kit`로 묶음) + 받는 PC용 `설치/시작/종료/백업.bat`(**영어만** — UTF-8 한글이 든 bat는 cmd가 줄을 잘못 읽음) → `wewant.ps1`(UTF-8 BOM, 실제 작업). 설치는 db·backup 켜기 → restore.sh로 데이터 복원 → `compose up`(migrate는 변경 없음·시드 건너뜀)

## 디자인 시스템 (2026-11-30 리뉴얼 — Deep Indigo Minimalism)
- **색은 `src/app/globals.css` 토큰으로만** 쓴다(화면 코드에 색 코드·`amber-500` 같은 기본 색 이름을 직접 쓰지 않는다). 브랜드 `brand`(#110478)·`brand-navy`·`primary-hover`·`brand-accent`(포커스 링)·`brand-soft`·`selected`, 의미 색 `success`·`warning`·`destructive`·`info`와 각 `-soft` 배경. 예외: 그래프 색은 `src/lib/chart-colors.ts`(사용자 지정)
- 글꼴: Pretendard 가변 글꼴을 `src/app/fonts/`에 포함(OFL), `next/font/local`로 제공. 외부 글꼴 서버 금지
- 화면 틀: `src/app/(main)/layout.tsx` = 사이드바(`components/layout/app-sidebar.tsx`, 메뉴는 `nav-items.ts`) + 상단 바(`top-bar.tsx`: 위치 표시·Ctrl+K·알림·사용자 메뉴) + 본문. 새 화면을 만들면 `nav-items.ts`에 메뉴를 추가한다
- 화면 맨 위는 `PageHeader`(제목 24px), 묶음은 `Panel` 또는 `rounded-lg border border-border bg-card`, 빈 상태는 `EmptyState` (`components/page-header.tsx`, `empty-state.tsx`)
- 동적 화면(위원회 상세 등)은 `<PageCrumbs items=[...] />`로 위치 표시를 정한다
- **목록 화면 = 두 상자**(`DataTable`): ① 조회 조건 상자(검색칸 한 줄 + 같은 폭 격자의 선택칸, 선택칸이 2개 이하면 한 줄, 기본값과 다른 조건은 "적용 중" 칩·조건 초기화) ② 결과 상자(머리줄: 건수·`toolbar` 버튼 → 표 → 페이지 이동). 위원 조회는 서버 양식이라 같은 모양으로 따로 맞춤(`members/page.tsx`)
- **행 작업은 체크박스로 하나 고르면 결과 상자 머리줄이 작업 줄로 바뀐다**(위원회·위원 명부·부서·직위명·사용자). 행마다 버튼·⋯ 메뉴를 두지 않는다. 체크박스 열 `useRowSelection`(`selection.tsx`, 위원회·위원 명부는 자체 처리), 작업 줄 `SelectionBar`(고른 항목·버튼·선택 해제)를 고른 행이 있을 때만 `actionBar`로 넘기고, 없을 때는 `selectionHint` 안내. 할 수 없는 작업은 흐리게 + `WithReason`으로 이유. 위험한 작업은 `DANGER_BUTTON`(빨강), 다시 활성화는 초록
- 부서(국소·부서)를 고르는 선택칸은 **부서코드 순**으로 정렬한다(가나다순 아님)
- 통합 검색 서버 동작은 `src/app/(main)/search-actions.ts`(위원회 이름만). 위원 검색은 위원 조회 화면으로 보낸다
- 대비: 본문·보조 글자 AA(4.5:1), 입력칸 테두리 3:1 이상으로 맞춰 두었다. 색을 바꾸면 다시 계산한다

## 위원회 등록 개선 (2026-12-01)
- 설치근거 `inst_basis`(법령·조례·규칙·훈령·기타)와 설치유형 `inst_type`(강행·임의)은 다른 칸이다. 예시 엑셀의 `inst_type` 열은 설치근거로 읽는다(`seed.ts`)
- 정원: `member_cap`(최대) + `member_cap_min`(범위일 때만). 표시·미달 판정은 `comm-rules.ts`의 `formatCapacity`·`isUnderCapacity`. 폼의 `cap_mode`는 저장하지 않는 칸
- 글자로 찾아 고르는 선택칸은 `components/form/combo-field.tsx`(포함 검색). 필수 칸은 `FormField`에 `required`(빨간 *)
- 삭제(잘못 입력): `deleteAppoint`(appoint-actions.ts), `deleteComm`(committees/actions.ts), 규칙 `rules/delete-rules.ts`. 위원회는 위촉 기록·회의내역이 모두 없을 때만 삭제

## 임기 방식 (2026-12-02)
- `TB_Comm.term_mode`(고정·없음(무기한)·회의별), `term_yr`·`reappoint_num`은 고정일 때만(그 밖에는 null). **고정 임기에서 `reappoint_num` = null은 연임 제한 없음**(등록 창의 연임 제한 "제한 없음", 폼의 `reappoint_mode`는 저장하지 않는 칸). 임기 없음은 위촉직도 만료 예정일 없이(경고 없음). 규칙 `rules/term-mode-rules.ts`(resolveExpireDueByMode·reappointBlock·inExpiryAlerts·meetingAppointError·termModeLabel·reappointLabel, 테스트 있음) — **만료 예정일은 `resolveExpireDueByMode`로 구한다**(term_yr가 null일 수 있음)
- 회의별 위촉: 위촉 건 `meeting_id`(회의 연결, 필수), 신규 위촉 창에서 회의를 고르면 위촉일=회의일·심의 종료일 기본=회의일. 명부 "회의 종료 해촉" → `dismissByMeeting`. 임기만료 알림(홈·상단 알림)에서 제외. 연결된 위촉 건이 있는 회의는 삭제 거부

## 회의내역 (2026-12-01)
- 테이블 `TB_Meeting`(`m00001`), 위원회 상세의 위원 명부 아래 `committees/[commId]/meetings.tsx`. 서버 동작 `meeting-actions.ts`(createMeeting·updateMeeting·deleteMeeting, 담당자·총괄만 `canEditComm`)
- 연도별 목록(〈 2026년 〉, 처음은 올해), 규칙 `rules/meeting-rules.ts`(meetingsOfYear·meetingYearSummary·한글 표기), 입력 검사 `validation/meeting.ts` — 테스트 있음
- 회의명칭을 누르면 읽기 전용 상세 창(열람만 가능한 사람도). `DataTable`의 `headerStart`(머리줄 앞 연도 이동)·`emptyAction`(회의가 있는 다른 연도 바로가기)
- 공통 대화상자(`ui/dialog.tsx`)는 화면 높이를 넘으면 안에서 스크롤된다(max-h + overflow-y-auto). **바깥을 눌러도 닫히지 않는다**(취소·X·Esc로만, 읽기 전용 창은 `closeOnOutsideClick`)
- 날짜 칸: 공통 `Input`이 `type="date"`에 `max="9999-12-31"`을 기본으로 넣는다 — 없으면 브라우저가 연도를 6자리까지 받아 1980 다음 12를 쳐도 월로 넘어가지 않는다(198012년)
- **개발 DB에 `npm run db:seed`를 다시 돌리지 않는다** — 예시 행을 덮어써 화면에서 바꾼 내용(담당자 등)이 되돌아가고 지운 행이 되살아난다. 예시를 더하려면 그 행만 넣는다
- **비활성 위원회 잠금**: 위원 명부·회의내역은 조회만. 서버 동작(appoint·meeting·import)은 권한 확인 바로 뒤 `inactiveCommLock(comm_activ)`로 막고, 상세 화면은 `canEditRecords = canEdit && comm_activ`로 버튼을 숨기고 안내를 띄운다
- 삭제 확인은 `components/form/delete-choice-dialog.tsx`(2단계): 먼저 잘못 입력인지 해촉·폐지인지 묻고(후자는 해촉·비활성화 창으로), 잘못 입력이면 복구 불가 경고 후 삭제. 버튼 이름은 그냥 "삭제"
