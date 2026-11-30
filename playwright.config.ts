/**
 * Playwright 권한 시나리오 테스트 설정 — 실행: npm run e2e
 *
 * 개발 DB를 건드리지 않도록 같은 DB 서버의 테스트 전용 DB(wewant_e2e)를 쓰고,
 * 테스트용 앱을 포트 3100에 따로 띄운다(빌드 폴더 .next-e2e — 개발 서버와 겹치지 않음).
 * 테스트 계정 비밀번호는 .env의 SEED_DEFAULT_PASSWORD를 코드가 직접 읽는다(화면·로그에 출력하지 않음).
 * 먼저 DB가 떠 있어야 한다: npm run db:up
 */
import "dotenv/config";
import { defineConfig, devices } from "@playwright/test";
import { E2E_BASE_URL, e2eDatabaseUrl } from "./e2e/env";

export default defineConfig({
  testDir: "./e2e",
  // 시나리오들이 같은 DB 상태를 이어 쓰므로 한 줄로 차례대로 실행
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["html", { open: "never" }]],
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: E2E_BASE_URL,
    locale: "ko-KR",
    timezoneId: "Asia/Seoul",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npx next dev -p 3100",
    url: `${E2E_BASE_URL}/login`,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      NEXT_DIST_DIR: ".next-e2e",
      DATABASE_URL: e2eDatabaseUrl(),
      BETTER_AUTH_URL: E2E_BASE_URL,
    },
  },
});
