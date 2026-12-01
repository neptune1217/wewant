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

  // 부서A가 홈에서 7일로 승인
  const a = await loginAs(browser, DEPT_A);
  await expect(a.getByText("위원 중복 위촉 확인 (테스트)")).toBeVisible();
  const approve = a.getByRole("dialog");
  await clickUntilVisible(a.getByRole("button", { name: "승인", exact: true }), approve);
  await expect(approve.getByLabel("열람 기간 (일)")).toHaveValue("7");
  await approve.getByRole("button", { name: "승인", exact: true }).click();
  await expect(a.getByText("처리할 요청이 없습니다.")).toBeVisible();

  // 부서B: 이제 상세가 보이지만 읽기 전용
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
  const res = await page.request.get("/committees/c00003/import/template");
  expect(res.status()).toBe(200);
  await page.context().close();
});
