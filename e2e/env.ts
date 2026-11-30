/** Playwright 테스트 환경 값 (테스트 전용 DB·주소) */
export const E2E_BASE_URL = "http://localhost:3100";
export const E2E_DB_NAME = "wewant_e2e";

/** .env의 DATABASE_URL에서 DB 이름만 테스트 전용으로 바꾼 주소 */
export function e2eDatabaseUrl(): string {
  const base = process.env.DATABASE_URL;
  if (!base) throw new Error(".env에 DATABASE_URL이 없습니다.");
  const url = new URL(base);
  url.pathname = `/${E2E_DB_NAME}`;
  return url.toString();
}

/** 같은 DB 서버의 관리용 DB(postgres) 주소 — 테스트 DB를 만들 때만 쓴다 */
export function adminDatabaseUrl(): string {
  const url = new URL(process.env.DATABASE_URL!);
  url.pathname = "/postgres";
  url.search = "";
  return url.toString();
}
