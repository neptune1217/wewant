/**
 * 위원회 임기 방식 규칙 (순수 함수, DB와 무관)
 *
 * - FIXED(고정 임기): 지금까지의 방식. 위촉직 만료 예정일 = 위촉일 + 임기년수 − 1일, 연임 가능
 * - NONE(임기 없음, 무기한): 당연직만 있거나, 위촉직이어도 임기 규정이 없는 위원회.
 *   만료 예정일 없음(직접 넣은 경우만), 연임 없음, 해촉할 때까지 재임
 * - 고정 임기의 연임 가능횟수: 숫자(0 = 연임 불가) 또는 null(제한 없음)
 * - PER_MEETING(회의별 위촉): 회의 때마다 위촉하고 안건 심의가 끝나면 해촉.
 *   위촉일 = 회의일, 만료 예정일 = 심의 종료일(기본은 같은 날, 며칠 뒤도 가능). 연임 없음, 임기만료 알림 제외,
 *   "회의 종료 일괄 해촉"으로 정리한다
 */
import { resolveExpireDue, type AppointTypeCode } from "./term";

export type TermMode = "FIXED" | "NONE" | "PER_MEETING";

export const TERM_MODE_LABEL: Record<TermMode, string> = {
  FIXED: "고정 임기",
  NONE: "임기 없음 (무기한)",
  PER_MEETING: "회의별 위촉",
};

/** 위원회 상세 "임기" 칸 */
export function termModeLabel(mode: TermMode, termYr: number | null): string {
  if (mode === "FIXED") return termYr ? `${termYr}년` : "-";
  if (mode === "NONE") return "임기 없음 (무기한)";
  return "회의별 위촉 (안건 심의가 끝나면 해촉)";
}

/** 임기 방식별 만료 예정일. manual = 화면에서 직접 넣은 날짜(보궐·심의 종료일 등) */
export function resolveExpireDueByMode(input: {
  mode: TermMode;
  appointType: AppointTypeCode;
  start: Date;
  termYr: number | null;
  manual?: Date | null;
}): { expireDue: Date | null } | { error: string } {
  if (input.appointType === "EX_OFFICIO") return { expireDue: null };
  if (input.manual && input.manual.getTime() < input.start.getTime()) {
    return { error: "만료 예정일은 위촉일과 같거나 이후여야 합니다." };
  }
  switch (input.mode) {
    case "FIXED":
      if (!input.termYr) return { error: "위원회의 임기년수가 없습니다. 위원회 정보에서 임기를 먼저 넣으세요." };
      return resolveExpireDue({ appointType: input.appointType, start: input.start, termYr: input.termYr, manual: input.manual });
    case "NONE":
      return { expireDue: input.manual ?? null };
    case "PER_MEETING":
      return { expireDue: input.manual ?? input.start };
  }
}

/** 연임 가능 여부 — 고정 임기 위원회만. 막으면 이유 */
export function reappointBlock(mode: TermMode): string | null {
  if (mode === "FIXED") return null;
  return mode === "NONE"
    ? "임기가 없는 위원회(무기한)는 연임하지 않습니다. 해촉할 때까지 계속 재임합니다."
    : "회의별 위촉 위원회는 연임하지 않습니다. 다음 회의 때 새로 위촉하세요.";
}

/** 임기만료 알림에 넣을지 — 회의별 위촉은 회의 종료 일괄 해촉으로 처리하므로 뺀다 */
export function inExpiryAlerts(mode: TermMode): boolean {
  return mode !== "PER_MEETING";
}

/** 위원회 상세 "연임 가능횟수" 칸 */
export function reappointLabel(mode: TermMode, reappointNum: number | null): string {
  if (mode !== "FIXED") return "해당 없음";
  if (reappointNum === null) return "제한 없음";
  return reappointNum === 0 ? "연임 불가" : `${reappointNum}회`;
}

/** 회의별 위촉 위원회의 위촉직은 어느 회의 때문인지 꼭 고른다 (회의 종료 일괄 해촉에 쓴다) */
export function meetingAppointError(mode: TermMode, appointType: AppointTypeCode, meetingId: string | null): string | null {
  if (mode !== "PER_MEETING" || appointType !== "APPOINTED") return null;
  return meetingId ? null : "회의별 위촉 위원회는 어느 회의 때문에 위촉하는지 회의를 골라야 합니다.";
}
