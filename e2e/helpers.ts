/** 시나리오 공용 도우미 */
import { expect, type Browser, type Locator, type Page } from "@playwright/test";
import { Client } from "pg";
import { e2eDatabaseUrl } from "./env";

/** 가상 계정 (예시 데이터 기준) */
export const ADMIN = "u00001"; // 총괄
export const DEPT_A = "u00002"; // 부서A — 주요업무평가위원회(c00002) 담당
export const DEPT_B = "u00003"; // 부서B — 교육도시위원회(c00003)·테스트 위원회 담당
export const DEPT_C = "u00004"; // 잠금 시나리오용

function seedPassword(): string {
  const p = process.env.SEED_DEFAULT_PASSWORD;
  if (!p) throw new Error(".env에 SEED_DEFAULT_PASSWORD가 없습니다.");
  return p;
}

/** 로그인 화면에서 아이디·비밀번호 입력 후 제출 */
export async function submitLogin(page: Page, loginId: string, password = seedPassword()) {
  await page.goto("/login");
  await page.getByLabel("아이디").fill(loginId);
  await page.getByLabel("비밀번호").fill(password);
  await page.getByRole("button", { name: "로그인" }).click();
}

/** 새 브라우저 창(쿠키 분리)에서 로그인까지 마친 화면 */
export async function loginAs(browser: Browser, loginId: string): Promise<Page> {
  const context = await browser.newContext();
  const page = await context.newPage();
  await submitLogin(page, loginId);
  await expect(page.getByRole("heading", { name: /안녕하세요/ })).toBeVisible();
  return page;
}

/** 화면이 준비되기 전 클릭이 무시될 수 있어, 열려야 할 것이 보일 때까지 다시 누른다 */
export async function clickUntilVisible(button: Locator, target: Locator) {
  await expect(async () => {
    await button.click();
    await expect(target).toBeVisible({ timeout: 1_500 });
  }).toPass({ timeout: 15_000 });
}

/** 테스트 DB에 직접 SQL (세션 시간 조작·결과 확인용) */
export async function sql<T extends Record<string, unknown> = Record<string, unknown>>(
  text: string,
  params: unknown[] = [],
): Promise<T[]> {
  const db = new Client({ connectionString: e2eDatabaseUrl() });
  await db.connect();
  try {
    return (await db.query(text, params)).rows as T[];
  } finally {
    await db.end();
  }
}

export const FORBIDDEN_HEADING = "접근 권한이 없습니다";
