/**
 * 회의내역 입력 규칙 (Zod). 화면의 폼과 서버 동작이 같은 규칙을 쓴다.
 * 필수: 회의명칭·개최 연월일·회의유형·개최방식. 나머지는 빈 칸이면 null.
 */
import { z } from "zod";
import { parseDate } from "@/lib/rules/term";

const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label}은(는) ${max}자 이하입니다.`)
    .transform((v) => (v === "" ? null : v))
    .nullable()
    .default(null);

export const MeetingSchema = z.object({
  meeting_name: z.string().trim().min(1, "회의명칭을 입력하세요.").max(100, "회의명칭은 100자 이하입니다."),
  meeting_date: z
    .string({ message: "개최 연월일을 입력하세요." })
    .trim()
    .min(1, "개최 연월일을 입력하세요.")
    .transform((v, ctx) => {
      try {
        return parseDate(v);
      } catch {
        ctx.addIssue({ code: "custom", message: "개최 연월일이 올바른 날짜가 아닙니다." });
        return z.NEVER;
      }
    }),
  meeting_type: z.enum(["REGULAR", "EXTRA"], { message: "회의유형을 고르세요." }),
  meeting_method: z.enum(["FACE", "WRITTEN", "VIDEO"], { message: "개최방식을 고르세요." }),
  attendee_cnt: z
    .preprocess(
      (v) => (v === "" || v === undefined || v === null ? null : v),
      z.coerce
        .number({ message: "참석인원을 숫자로 입력하세요." })
        .int("참석인원은 정수입니다.")
        .min(0, "참석인원은 0 이상입니다.")
        .max(1000, "참석인원은 1000 이하입니다.")
        .nullable(),
    )
    .default(null),
  main_content: optionalText(2000, "주요내용"),
  place: optionalText(100, "장소"),
  remark: optionalText(500, "비고"),
});

export type MeetingInput = z.infer<typeof MeetingSchema>;
