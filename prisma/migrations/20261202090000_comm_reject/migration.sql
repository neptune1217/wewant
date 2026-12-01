-- 위원회 등록 반려: 사유·처리자·일시 (모두 null 가능, 기존 행은 반려 없음)
-- AlterTable
ALTER TABLE "TB_Comm" ADD COLUMN     "reject_reason" TEXT,
ADD COLUMN     "rejected_at" TIMESTAMPTZ(3),
ADD COLUMN     "rejected_by" TEXT;

-- AddForeignKey
ALTER TABLE "TB_Comm" ADD CONSTRAINT "TB_Comm_rejected_by_fkey" FOREIGN KEY ("rejected_by") REFERENCES "TB_User"("user_id") ON DELETE RESTRICT ON UPDATE CASCADE;

