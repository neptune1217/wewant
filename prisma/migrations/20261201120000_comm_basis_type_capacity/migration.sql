-- 위원회: 설치유형(법령·조례·기타)을 "설치근거"로 이름을 바꾸고 규칙·훈령 추가,
-- 새 "설치유형"(강행·임의)과 범위 정원의 최소 정원 칸 추가

-- 1) 설치근거: 기존 선택값 형식과 칸 이름 변경, 값 추가
ALTER TYPE "InstType" RENAME TO "InstBasis";
ALTER TYPE "InstBasis" ADD VALUE '규칙' BEFORE '기타';
ALTER TYPE "InstBasis" ADD VALUE '훈령' BEFORE '기타';
ALTER TABLE "TB_Comm" RENAME COLUMN "inst_type" TO "inst_basis";

-- 2) 설치유형(강행·임의): 기존 위원회는 설치근거가 법령이면 강행, 나머지는 임의로 채운다
CREATE TYPE "InstType" AS ENUM ('강행', '임의');
ALTER TABLE "TB_Comm" ADD COLUMN "inst_type" "InstType";
UPDATE "TB_Comm" SET "inst_type" = CASE WHEN "inst_basis" = '법령' THEN '강행'::"InstType" ELSE '임의'::"InstType" END;
ALTER TABLE "TB_Comm" ALTER COLUMN "inst_type" SET NOT NULL;

-- 3) 범위 정원의 최소 정원 (고정 정원이면 null)
ALTER TABLE "TB_Comm" ADD COLUMN "member_cap_min" INTEGER;
