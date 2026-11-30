/**
 * Prisma ↔ PostgreSQL 연결 어댑터 (앱·시드·비상 명령이 함께 쓴다).
 *
 * 연결의 시간대를 반드시 UTC로 고정한다.
 * DB 서버 기본 시간대가 Asia/Seoul이면(@prisma/adapter-pg 7.10.1 기준) JS 시각이 9시간 어긋나게 저장·해석된다.
 * (앱 안에서만 보면 맞아 보이지만, DB의 now()·기본값·SQL 조회·백업과 9시간 차이 — 13단계에서 발견)
 * 화면의 한국 시간 표시는 각 화면이 Asia/Seoul로 바꿔 보여 준다.
 */
import { PrismaPg } from "@prisma/adapter-pg";

export const PG_SESSION_OPTIONS = "-c TimeZone=UTC";

export function pgAdapter(connectionString: string) {
  return new PrismaPg({ connectionString, options: PG_SESSION_OPTIONS });
}
