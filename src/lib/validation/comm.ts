/**
 * 위원회 입력 규칙 (Zod). 화면의 폼과 서버 동작이 같은 규칙을 쓴다.
 */
import { z } from "zod";
import { capacityRangeError, legalBasisError } from "@/lib/rules/comm-rules";

/** 빈 칸은 null로 저장 */
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label}은(는) ${max}자 이하입니다.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .default(null);

const intField = (label: string, min: number, max: number) =>
  z.coerce
    .number({ message: `${label}을(를) 숫자로 입력하세요.` })
    .int(`${label}은(는) 정수입니다.`)
    .min(min, `${label}은(는) ${min} 이상입니다.`)
    .max(max, `${label}은(는) ${max} 이하입니다.`);

/** 빈 칸이면 null인 정수 */
const optionalInt = (label: string, min: number, max: number) =>
  z.preprocess((v) => (v === "" || v === undefined || v === null ? null : v), intField(label, min, max).nullable()).default(null);

export const CommSchema = z
  .object({
    comm_name: z.string().trim().min(1, "위원회명을 입력하세요.").max(100, "위원회명은 100자 이하입니다."),
    dept_id: z.string().trim().min(1, "소관부서를 고르세요."),
    mng_user_id: z.string().trim().min(1, "담당자를 고르세요."),
    inst_basis: z.enum(["LAW", "ORDINANCE", "RULE", "DIRECTIVE", "ETC"], { message: "설치근거를 고르세요." }),
    inst_type: z.enum(["MANDATORY", "OPTIONAL"], { message: "설치유형을 고르세요." }),
    legal_1: optionalText(200, "근거법령명"),
    legal_2: optionalText(200, "근거 자치법규명"),
    op_type: z.enum(["STANDING", "NON_STANDING"], { message: "운영형태를 고르세요." }),
    /** 정원 방식: 고정(한 숫자) / 범위(최소~최대). 저장하지 않고 member_cap_min을 정하는 데만 쓴다 */
    cap_mode: z.enum(["FIXED", "RANGE"]).default("FIXED"),
    member_cap: intField("정원", 1, 500),
    member_cap_min: z.preprocess((v) => (v === "" || v === undefined ? null : v), intField("최소 정원", 1, 500).nullable()).default(null),
    /** 임기 방식: 고정 임기 / 임기 없음(무기한) / 회의별 위촉. 임기·연임 칸은 고정 임기일 때만 받는다 */
    term_mode: z.enum(["FIXED", "NONE", "PER_MEETING"], { message: "임기 방식을 고르세요." }).default("FIXED"),
    term_yr: optionalInt("임기년수", 1, 10),
    /** 고정 임기의 연임 제한: 횟수 지정(0 = 연임 불가) / 제한 없음(reappoint_num = null). 저장하지 않는 칸 */
    reappoint_mode: z.enum(["LIMITED", "UNLIMITED"]).default("LIMITED"),
    reappoint_num: optionalInt("연임 가능횟수", 0, 20),
  })
  .superRefine((v, ctx) => {
    if (v.term_mode === "FIXED") {
      if (v.term_yr === null) ctx.addIssue({ code: "custom", path: ["term_yr"], message: "임기년수를 입력하세요." });
      if (v.reappoint_mode === "LIMITED" && v.reappoint_num === null) ctx.addIssue({ code: "custom", path: ["reappoint_num"], message: "연임 가능횟수를 입력하세요." });
    }
    const err = legalBasisError(v.inst_basis, v.legal_1, v.legal_2);
    if (err) ctx.addIssue({ code: "custom", path: [err.field], message: err.message });
    if (v.cap_mode === "RANGE") {
      if (v.member_cap_min === null) {
        ctx.addIssue({ code: "custom", path: ["member_cap_min"], message: "최소 정원을 입력하세요." });
      } else {
        const capErr = capacityRangeError(v.member_cap_min, v.member_cap);
        if (capErr) ctx.addIssue({ code: "custom", path: ["member_cap_min"], message: capErr });
      }
    }
  })
  // 고정 정원이면 최소 정원은 비운다. cap_mode는 DB에 없는 칸이라 뺀다
  // 임기 없음·회의별 위촉이면 임기·연임 칸은 비운다
  .transform(({ cap_mode, reappoint_mode, ...v }) => ({
    ...v,
    member_cap_min: cap_mode === "RANGE" ? v.member_cap_min : null,
    term_yr: v.term_mode === "FIXED" ? v.term_yr : null,
    // 고정 임기 + 횟수 지정일 때만 숫자, 제한 없음·다른 임기 방식이면 null
    reappoint_num: v.term_mode === "FIXED" && reappoint_mode === "LIMITED" ? v.reappoint_num : null,
  }));

export type CommInput = z.infer<typeof CommSchema>;

/** 위원회 등록 반려 — 사유 필수 (담당자에게 그대로 보인다) */
export const RejectSchema = z.object({
  reject_reason: z.string().trim().min(1, "반려 사유를 입력하세요.").max(200, "반려 사유는 200자 이하입니다."),
});
