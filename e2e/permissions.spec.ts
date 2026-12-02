/**
 * 권한 시나리오 (총괄 / 부서A / 부서B) — 화면을 거쳐 실제로 거부·허용되는지 확인한다.
 * 데이터는 global-setup이 만든 테스트 전용 DB의 예시 데이터(가상).
 */
import { expect, test } from "@playwright/test";
import {
  ADMIN,
  clickUntilVisible,
  DEPT_A,
  DEPT_B,
  DEPT_C,
  FORBIDDEN_HEADING,
  loginAs,
  sql,
  submitLogin,
} from "./helpers";

test.describe.configure({ mode: "serial" });

test("부서A: 관리 화면·다른 사람 정보·남의 위원회 편집은 모두 거부", async ({ browser }) => {
  const page = await loginAs(browser, DEPT_A);

  for (const path of ["/admin/users", "/admin/depts", "/admin/positions", `/users/${DEPT_B}`, `/users/${ADMIN}`, "/committees/c00003/import"]) {
    await page.goto(path);
    await expect(page.getByRole("heading", { name: FORBIDDEN_HEADING }), path).toBeVisible();
  }

  // 본인 정보는 보인다
  await page.goto(`/users/${DEPT_A}`);
  await expect(page.getByRole("heading", { name: "내 정보" })).toBeVisible();

  // 남의 위원회(부서B 담당): 상세·명부 대신 열람 요청 안내, 수정 버튼 없음
  await page.goto("/committees/c00003");
  await expect(page.getByText("담당자(박자치)와 총괄담당자만 볼 수 있습니다")).toBeVisible();
  await expect(page.getByRole("button", { name: "수정", exact: true })).toHaveCount(0);

  // 남의 위원회 엑셀 양식 주소를 직접 불러도 거부
  const res = await page.request.get("/committees/c00003/import/template");
  expect(res.status()).toBe(403);

  // 본인 담당 위원회는 수정·위촉 가능
  await page.goto("/committees/c00002");
  await expect(page.getByRole("button", { name: "수정", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "신규 위촉" })).toBeVisible();
  await page.context().close();
});

test("부서B 열람 요청 → 부서A 승인 → 부서B는 읽기 전용(수정 불가)", async ({ browser }) => {
  // 부서B가 부서A의 위원회 열람을 요청
  const b = await loginAs(browser, DEPT_B);
  await b.goto("/committees/c00002");
  await expect(b.getByText("상세 정보와 위원 명부는")).toBeVisible();
  const dialog = b.getByRole("dialog");
  await clickUntilVisible(b.getByRole("button", { name: "열람 요청" }), dialog);
  await dialog.getByLabel("요청 사유").fill("위원 중복 위촉 확인 (테스트)");
  await dialog.getByRole("button", { name: "요청" }).click();
  await expect(b.getByText("열람 요청 대기").first()).toBeVisible();

  // 부서A가 홈에서 7일로 승인 (먼저 알림에 요청이 와 있는지)
  const a = await loginAs(browser, DEPT_A);
  await a.getByRole("button", { name: /^알림 \d+건$/ }).click();
  await expect(a.getByText("박자치 님의 열람 요청")).toBeVisible();
  await a.keyboard.press("Escape");
  await expect(a.getByText("위원 중복 위촉 확인 (테스트)")).toBeVisible();
  const approve = a.getByRole("dialog");
  await clickUntilVisible(a.getByRole("button", { name: "승인", exact: true }), approve);
  await expect(approve.getByLabel("열람 기간 (일)")).toHaveValue("7");
  await approve.getByRole("button", { name: "승인", exact: true }).click();
  await expect(a.getByText("처리할 일이 없습니다")).toBeVisible();

  // 부서B: 알림에 승인 결과, 이제 상세가 보이지만 읽기 전용
  await b.goto("/");
  await b.getByRole("button", { name: /^알림 \d+건$/ }).click();
  await expect(b.getByText("열람 요청 승인 — 주요업무평가위원회")).toBeVisible();
  await b.goto("/committees/c00002");
  await expect(b.getByText("읽기 전용 열람 중입니다")).toBeVisible();
  await expect(b.getByRole("heading", { name: "위원 명부" })).toBeVisible();
  for (const name of ["수정", "신규 위촉", "비활성화"]) {
    await expect(b.getByRole("button", { name, exact: true })).toHaveCount(0);
  }
  await expect(b.getByRole("link", { name: "엑셀로 일괄 등록" })).toHaveCount(0);
  // 일괄 등록 화면 주소를 직접 열어도 거부
  await b.goto("/committees/c00002/import");
  await expect(b.getByRole("heading", { name: FORBIDDEN_HEADING })).toBeVisible();

  await a.context().close();
  await b.context().close();
});

test("비밀번호 5번 연속 틀리면 잠김 → 맞는 비밀번호도 거부 → 총괄이 풀면 로그인", async ({ browser }) => {
  const context = await browser.newContext();
  const page = await context.newPage();

  for (let i = 1; i <= 5; i++) {
    await submitLogin(page, DEPT_C, "wrong-password-for-test");
    await expect(page.getByText("아이디 또는 비밀번호가 올바르지 않습니다.")).toBeVisible();
  }
  const [locked] = await sql<{ locked_at: Date | null; failed_login_count: number }>(
    `select locked_at, failed_login_count from "TB_User" where user_id = $1`,
    [DEPT_C],
  );
  expect(locked.failed_login_count).toBe(5);
  expect(locked.locked_at).not.toBeNull();

  // 맞는 비밀번호도 거부
  await submitLogin(page, DEPT_C);
  await expect(page.getByText("계정이 잠겼습니다")).toBeVisible();

  // 총괄이 사용자 관리에서 잠금 해제
  const admin = await loginAs(browser, ADMIN);
  await admin.goto("/admin/users");
  const row = admin.getByRole("row").filter({ hasText: DEPT_C });
  await expect(row.getByText("잠김")).toBeVisible();
  // 체크박스로 고르고 표 위 작업 줄의 "잠금 해제"
  const unlockButton = admin.getByRole("group", { name: "선택한 사용자 작업" }).getByRole("button", { name: "잠금 해제" });
  await expect(async () => {
    await row.getByRole("checkbox").check();
    await expect(unlockButton).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
  const confirm = admin.getByRole("alertdialog");
  await clickUntilVisible(unlockButton, confirm);
  await confirm.getByRole("button", { name: "잠금 해제" }).click();
  await expect(row.getByText("잠김")).toHaveCount(0);

  // 이제 로그인된다
  await submitLogin(page, DEPT_C);
  await expect(page.getByRole("heading", { name: /안녕하세요/ })).toBeVisible();

  await admin.context().close();
  await context.close();
});

test("30분 동안 쓰지 않으면 다음 화면에서 로그인 화면으로", async ({ browser }) => {
  const page = await loginAs(browser, DEPT_A);
  await page.goto("/committees");
  await expect(page.getByRole("heading", { name: "위원회", exact: true })).toBeVisible();

  // 이 브라우저의 세션 (쿠키 값 "토큰.서명"의 앞부분이 TB_Session.token)
  const cookie = (await page.context().cookies()).find((c) => c.name.endsWith("session_token"));
  const token = decodeURIComponent(cookie!.value).split(".")[0];

  // 마지막 사용 시각을 31분 전으로
  await sql(`update "TB_Session" set updated_at = now() - interval '31 minutes' where token = $1`, [token]);
  await page.goto("/committees");
  await expect(page).toHaveURL(/\/login\?expired=idle/);
  await expect(page.getByText("30분 동안 사용하지 않아 자동으로 로그아웃되었습니다")).toBeVisible();
  // 만료된 그 세션은 DB에서 지워졌다
  expect(await sql(`select 1 from "TB_Session" where token = $1`, [token])).toHaveLength(0);
  await page.context().close();
});

test("로그인 후 8시간이 지나면 계속 쓰고 있어도 로그인 화면으로", async ({ browser }) => {
  const page = await loginAs(browser, DEPT_A);
  await sql(
    `update "TB_Session" set created_at = now() - interval '8 hours 1 minute', updated_at = now() where user_id = $1`,
    [DEPT_A],
  );
  await page.goto("/");
  await expect(page).toHaveURL(/\/login\?expired=max/);
  await page.context().close();
});

test("총괄: 모든 위원회 수정·모든 사용자 정보·관리 화면 가능", async ({ browser }) => {
  const page = await loginAs(browser, ADMIN);
  await page.goto("/committees/c00003");
  await expect(page.getByRole("button", { name: "수정", exact: true })).toBeVisible();
  await page.goto(`/users/${DEPT_B}`);
  await expect(page.getByRole("heading", { name: "박자치 님 정보" })).toBeVisible();
  await page.goto("/admin/users");
  await expect(page.getByRole("button", { name: "사용자 등록" })).toBeVisible();
  // 입력 중 바깥(어두운 배경)을 눌러도 창이 닫히지 않고 입력이 남는다 — X 버튼으로만 닫힘
  const form = page.getByRole("dialog");
  await clickUntilVisible(page.getByRole("button", { name: "사용자 등록" }), form);
  await form.getByLabel("이름").fill("바깥클릭시험");
  await page.mouse.click(5, 5);
  await expect(form).toBeVisible();
  await expect(form.getByLabel("이름")).toHaveValue("바깥클릭시험");
  await form.getByRole("button", { name: "닫기" }).click();
  await expect(form).toHaveCount(0);
  // 날짜 칸은 연도를 4자리로 막아(max 9999-12-31) 1980을 치면 바로 월로 넘어간다.
  // (실제 타이핑 동작은 브라우저마다 달라 여기서는 설정만 확인 — 사람 입력은 브라우저 창에서 확인함)
  await page.goto("/committees/duplicates");
  await expect(page.getByLabel("생년월일 (선택)")).toHaveAttribute("max", "9999-12-31");
  const res = await page.request.get("/committees/c00003/import/template");
  expect(res.status()).toBe(200);
  await page.context().close();
});

test("위원회 등록 반려: 총괄이 사유와 함께 반려 → 담당자 알림·안내 → 다시 요청 → 총괄 승인", async ({ browser }) => {
  // 부서A가 등록한 승인 대기 위원회 (가상)
  await sql(
    `insert into "TB_Comm" (comm_id, comm_name, dept_id, mng_user_id, inst_basis, inst_type, op_type, member_cap, term_yr, reappoint_num, updated_at, comm_approved)
     select 'c90001', '반려시험위원회', dept_id, $1, '기타', '임의', '상설', 10, 2, 1, now(), false from "TB_User" where user_id = $1`,
    [DEPT_A],
  );

  // 총괄: 홈의 승인 요청에서 반려 (사유 필수)
  const admin = await loginAs(browser, ADMIN);
  const approvals = admin.locator("#comm-approvals").getByRole("listitem").filter({ hasText: "반려시험위원회" });
  const rejectDialog = admin.getByRole("dialog", { name: "위원회 등록 반려" });
  await clickUntilVisible(approvals.getByRole("button", { name: "반려" }), rejectDialog);
  await rejectDialog.getByRole("button", { name: "반려" }).click();
  await expect(rejectDialog.getByText("반려 사유를 입력하세요.")).toBeVisible();
  await rejectDialog.getByLabel("반려 사유").fill("근거 법령명이 빠졌습니다 (시험)");
  await rejectDialog.getByRole("button", { name: "반려" }).click();
  await expect(rejectDialog).toHaveCount(0);
  await expect(admin.locator("#comm-approvals").getByText("반려시험위원회")).toHaveCount(0);

  // 담당자(부서A): 알림·상세 안내에 사유, 다시 요청
  const owner = await loginAs(browser, DEPT_A);
  await owner.getByRole("button", { name: /^알림 \d+건$/ }).click();
  await expect(owner.getByText("위원회 등록 반려 — 반려시험위원회")).toBeVisible();
  await owner.goto("/committees/c90001");
  await expect(owner.getByText("사유: 근거 법령명이 빠졌습니다 (시험)")).toBeVisible();
  const resubmit = owner.getByRole("alertdialog");
  await clickUntilVisible(owner.getByRole("button", { name: "승인 다시 요청" }), resubmit);
  await resubmit.getByRole("button", { name: "다시 요청" }).click();
  await expect(owner.getByText("등록 요청이 반려되었습니다")).toHaveCount(0);

  // 총괄: 다시 승인 대기 목록에 보이고 승인
  await admin.goto("/");
  const again = admin.locator("#comm-approvals").getByRole("listitem").filter({ hasText: "반려시험위원회" });
  const approveDialog = admin.getByRole("alertdialog");
  await clickUntilVisible(again.getByRole("button", { name: "승인" }), approveDialog);
  await approveDialog.getByRole("button", { name: "승인" }).click();
  await expect(admin.locator("#comm-approvals")).toHaveCount(0);

  const [row] = await sql<{ comm_approved: boolean; rejected_at: Date | null }>(
    `select comm_approved, rejected_at from "TB_Comm" where comm_id = 'c90001'`,
  );
  expect(row).toEqual({ comm_approved: true, rejected_at: null });
  const notes = await sql<{ note: string }>(
    `select detail->>'note' as note from "TB_AuditLog" where target_id = 'c90001' order by log_id`,
  );
  expect(notes.map((n) => n.note)).toEqual(["반려", "승인 다시 요청", "승인"]);

  await admin.context().close();
  await owner.context().close();
});

test("임기·연임 제한 없음: 연임 제한 '제한 없음' 저장, 임기 없음(무기한) 위원회의 위촉직은 만료 예정일 없이", async ({ browser }) => {
  const admin = await loginAs(browser, ADMIN);

  // 고정 임기 위원회(c00002)의 연임 제한을 "제한 없음"으로
  await admin.goto("/committees/c00002");
  const form = admin.getByRole("dialog");
  await clickUntilVisible(admin.getByRole("button", { name: "수정", exact: true }), form);
  await form.getByRole("combobox", { name: "연임 제한" }).click();
  await admin.getByRole("option", { name: "제한 없음" }).click();
  await expect(form.getByLabel("연임 가능횟수")).toHaveCount(0);
  await form.getByRole("button", { name: "저장" }).click();
  await expect(form).toHaveCount(0);
  await expect(admin.getByText("제한 없음", { exact: true })).toBeVisible();
  const [c] = await sql<{ term_mode: string; reappoint_num: number | null }>(
    `select term_mode::text, reappoint_num from "TB_Comm" where comm_id = 'c00002'`,
  );
  expect(c).toEqual({ term_mode: "고정", reappoint_num: null });

  // 임기 없음(무기한)으로 바꾸면 위촉직도 만료 예정일 없이 "임기 없음"으로 표시
  await clickUntilVisible(admin.getByRole("button", { name: "수정", exact: true }), form);
  await form.getByRole("combobox", { name: "임기 방식" }).click();
  await admin.getByRole("option", { name: "임기 없음 (무기한)" }).click();
  await form.getByRole("button", { name: "저장" }).click();
  await expect(form).toHaveCount(0);
  await expect(admin.getByText("임기 없음 (무기한)", { exact: true })).toBeVisible();
  await sql(`update "TB_Appoint" set expire_due = null where comm_id = 'c00002' and appoint_type = '위촉직' and appoint_activ`);
  await admin.reload();
  await expect(admin.getByRole("cell", { name: "임기 없음" }).first()).toBeVisible();

  await admin.context().close();
});
