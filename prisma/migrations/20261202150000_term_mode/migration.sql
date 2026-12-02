-- 위원회 임기 방식(고정/없음/회의별). 기존 위원회는 모두 고정 임기. 임기·연임 칸은 고정일 때만 값이 있다
-- 회의별 위촉의 위촉 건 → 회의 연결 (회의 종료 일괄 해촉용)
-- CreateEnum
CREATE TYPE "TermMode" AS ENUM ('고정', '없음', '회의별');

-- AlterTable
ALTER TABLE "TB_Appoint" ADD COLUMN     "meeting_id" TEXT;

-- AlterTable
ALTER TABLE "TB_Comm" ADD COLUMN     "term_mode" "TermMode" NOT NULL DEFAULT '고정',
ALTER COLUMN "term_yr" DROP NOT NULL,
ALTER COLUMN "reappoint_num" DROP NOT NULL;

-- CreateIndex
CREATE INDEX "TB_Appoint_meeting_id_idx" ON "TB_Appoint"("meeting_id");

-- AddForeignKey
ALTER TABLE "TB_Appoint" ADD CONSTRAINT "TB_Appoint_meeting_id_fkey" FOREIGN KEY ("meeting_id") REFERENCES "TB_Meeting"("meeting_id") ON DELETE RESTRICT ON UPDATE CASCADE;

