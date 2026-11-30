/**
 * 비상용 계정 잠금 해제 — 총괄 계정이 모두 잠겨 화면에서 풀 사람이 없을 때 서버에서 실행한다.
 *
 *   개발 PC:    npm run user:unlock -- 아이디
 *   운영 서버:  docker compose run --rm tools npm run user:unlock -- 아이디
 *
 * 실패 횟수를 0으로, 잠금을 해제하고 TB_AuditLog에 남긴다. 비밀번호는 바꾸지 않는다.
 */
import "dotenv/config";
import { pgAdapter } from "../src/lib/db-adapter";
import { PrismaClient } from "../src/generated/prisma/client";
import { AuditAction } from "../src/generated/prisma/enums";

async function main() {
  const loginId = process.argv[2]?.trim().toLowerCase();
  if (!loginId) {
    console.error("사용법: npm run user:unlock -- 아이디");
    process.exit(1);
  }
  const prisma = new PrismaClient({ adapter: pgAdapter(process.env.DATABASE_URL!) });
  try {
    const user = await prisma.tB_User.findUnique({ where: { login_id: loginId } });
    if (!user) {
      console.error(`아이디 "${loginId}" 사용자가 없습니다.`);
      process.exitCode = 1;
      return;
    }
    if (!user.locked_at && user.failed_login_count === 0) {
      console.log(`${user.user_name}(${loginId}) 계정은 잠겨 있지 않습니다.`);
      return;
    }
    await prisma.$transaction([
      prisma.tB_User.update({ where: { id: user.id }, data: { locked_at: null, failed_login_count: 0 } }),
      prisma.tB_AuditLog.create({
        data: {
          user_id: user.id,
          action: AuditAction.UPDATE,
          target_table: "TB_User",
          target_id: user.id,
          detail: { note: "서버 명령으로 잠금 해제", before: { locked_at: user.locked_at?.toISOString() ?? null } },
        },
      }),
    ]);
    console.log(`${user.user_name}(${loginId}) 계정의 잠금을 풀었습니다.`);
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((e) => {
  console.error("잠금 해제 실패:", e);
  process.exit(1);
});
