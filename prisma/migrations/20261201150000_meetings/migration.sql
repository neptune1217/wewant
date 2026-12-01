-- 회의내역 (TB_Meeting). 고유코드 m00001 자동 채번 시퀀스를 먼저 만든다
CREATE SEQUENCE "tb_meeting_seq";

-- CreateEnum
CREATE TYPE "MeetingType" AS ENUM ('정기회의', '임시회의');

-- CreateEnum
CREATE TYPE "MeetingMethod" AS ENUM ('대면', '서면', '영상');

-- CreateTable
CREATE TABLE "TB_Meeting" (
    "meeting_id" TEXT NOT NULL DEFAULT ('m'::text || lpad((nextval('tb_meeting_seq'::regclass))::text, 5, '0'::text)),
    "comm_id" TEXT NOT NULL,
    "meeting_name" TEXT NOT NULL,
    "meeting_date" DATE NOT NULL,
    "attendee_cnt" INTEGER,
    "meeting_type" "MeetingType" NOT NULL,
    "meeting_method" "MeetingMethod" NOT NULL,
    "main_content" TEXT,
    "place" TEXT,
    "remark" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TB_Meeting_pkey" PRIMARY KEY ("meeting_id")
);

-- CreateIndex
CREATE INDEX "TB_Meeting_comm_id_meeting_date_idx" ON "TB_Meeting"("comm_id", "meeting_date");

-- AddForeignKey
ALTER TABLE "TB_Meeting" ADD CONSTRAINT "TB_Meeting_comm_id_fkey" FOREIGN KEY ("comm_id") REFERENCES "TB_Comm"("comm_id") ON DELETE RESTRICT ON UPDATE CASCADE;


ALTER SEQUENCE "tb_meeting_seq" OWNED BY "TB_Meeting"."meeting_id";
