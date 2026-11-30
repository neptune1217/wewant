/**
 * 테스트 시작 전 한 번: 테스트 전용 DB(wewant_e2e)를 처음 상태로 만든다.
 * 1) 테스트 전용 DB만 지우고 새로 만들기 (이름이 wewant_e2e가 아니면 멈춘다 — 개발·운영 DB 보호)
 * 2) 빈 DB에 마이그레이션 적용  3) 예시 데이터 전체 시드
 * 4) 시나리오용 계정(u00001~u00004)은 첫 비밀번호 변경·잠금 없이 바로 로그인되게
 */
import "dotenv/config";
import { execSync } from "node:child_process";
import { Client } from "pg";
import { adminDatabaseUrl, E2E_DB_NAME, e2eDatabaseUrl } from "./env";

export default async function globalSetup() {
  const target = new URL(e2eDatabaseUrl()).pathname.slice(1);
  if (target !== "wewant_e2e" || E2E_DB_NAME !== "wewant_e2e") {
    throw new Error(`테스트 전용 DB가 아닙니다: ${target}`);
  }

  const admin = new Client({ connectionString: adminDatabaseUrl() });
  await admin.connect();
  await admin.query(`drop database if exists "wewant_e2e" with (force)`);
  await admin.query(`create database "wewant_e2e"`);
  await admin.end();

  const env = { ...process.env, DATABASE_URL: e2eDatabaseUrl(), SEED_MODE: "full", SEED_ONLY_IF_EMPTY: "false" };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx prisma db seed", { env, stdio: "pipe" });

  const db = new Client({ connectionString: e2eDatabaseUrl() });
  await db.connect();
  await db.query(
    `update "TB_User" set must_change_pw = false, locked_at = null, failed_login_count = 0
     where user_id in ('u00001', 'u00002', 'u00003', 'u00004')`,
  );
  await db.end();
}
