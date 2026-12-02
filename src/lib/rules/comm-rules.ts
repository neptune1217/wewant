/**
 * 위원회(TB_Comm) 규칙 (순수 함수, DB와 무관)
 *
 * - 편집 권한: 담당자(mng_user_id) 한 사람 + 총괄 (CLAUDE.md 규칙 2)
 * - 담당자 변경(인사이동 인계)은 총괄만
 * - 부서 계정이 등록한 위원회는 총괄이 승인할 때까지 "승인 대기"이며 집계에서 빠진다
 */
import { canEditComm, isAdmin, type Actor, type CommRef } from "./permission-rules";

const NO_PERMISSION = "이 위원회를 수정할 권한이 없습니다.";

/** 위원회 등록 허용 여부. 문제가 없으면 null */
export function checkCommCreate(actor: Actor, input: { mngUserId: string }): string | null {
  if (!actor.active) return "위원회를 등록할 권한이 없습니다.";
  if (isAdmin(actor)) return null;
  if (input.mngUserId !== actor.userId) return "부서 계정은 본인을 담당자로만 등록할 수 있습니다.";
  return null;
}

/** 등록 직후 승인 여부: 총괄이 등록하면 바로 승인, 부서 계정이면 승인 대기 */
export function approvedOnCreate(actor: Actor): boolean {
  return isAdmin(actor);
}

/** 위원회 수정 허용 여부. 문제가 없으면 null */
export function checkCommUpdate(
  actor: Actor,
  comm: CommRef,
  input: { mngUserId: string },
): string | null {
  if (!canEditComm(actor, comm)) return NO_PERMISSION;
  if (!isAdmin(actor) && input.mngUserId !== comm.mngUserId) {
    return "담당자 변경은 총괄담당자만 할 수 있습니다.";
  }
  return null;
}

/** 설치근거 (법령·조례·규칙·훈령·기타) */
export type InstBasisCode = "LAW" | "ORDINANCE" | "RULE" | "DIRECTIVE" | "ETC";
/** 설치유형 (강행·임의) */
export type InstTypeCode = "MANDATORY" | "OPTIONAL";

/** 설치근거별 근거 이름 필수 입력: 법령 → 근거법령명, 조례·규칙·훈령 → 근거 자치법규명, 기타 → 선택 */
export function legalBasisError(
  basis: InstBasisCode,
  legal1: string | null,
  legal2: string | null,
): { field: "legal_1" | "legal_2"; message: string } | null {
  if (basis === "LAW" && !legal1) {
    return { field: "legal_1", message: "설치근거가 법령이면 근거법령명을 입력하세요." };
  }
  if ((basis === "ORDINANCE" || basis === "RULE" || basis === "DIRECTIVE") && !legal2) {
    return { field: "legal_2", message: "설치근거가 조례·규칙·훈령이면 근거 자치법규명을 입력하세요." };
  }
  return null;
}

/** 설치유형 기본값: 법령이면 강행, 나머지는 임의 (기존 위원회 채움·예시 데이터용) */
export function defaultInstType(basis: InstBasisCode): InstTypeCode {
  return basis === "LAW" ? "MANDATORY" : "OPTIONAL";
}

/** 정원 범위 확인. min이 null이면 고정 정원(max명). 문제가 없으면 null */
export function capacityRangeError(min: number | null, max: number): string | null {
  if (min !== null && min >= max) return "최소 정원은 최대 정원보다 작아야 합니다.";
  return null;
}

/** 정원 표시: 고정 "10명", 범위 "6~12명" */
export function formatCapacity(min: number | null, max: number): string {
  return min === null ? `${max}명` : `${min}~${max}명`;
}

/** 정원 미달: 범위 정원이고 현원이 최소 정원보다 적을 때 (표시만, 저장은 막지 않는다) */
export function isUnderCapacity(currentCount: number, min: number | null): boolean {
  return min !== null && currentCount < min;
}

/**
 * 통계·중복위촉 수·홈 요약 등 집계에 포함할 위원회인가: 활성이면서 승인된 위원회만.
 * 이후 단계의 모든 집계는 이 함수(또는 같은 조건의 DB 조건 COUNTED_COMM_WHERE)를 쓴다.
 */
export function isCountedComm(comm: { active: boolean; approved: boolean }): boolean {
  return comm.active && comm.approved;
}

/** DB 조회용 같은 조건 (Prisma where) */
export const COUNTED_COMM_WHERE = { comm_activ: true, comm_approved: true } as const;

export type CommStatus = "ACTIVE" | "PENDING" | "REJECTED" | "INACTIVE";

/**
 * 화면 표시용 상태: 운영 중 / 승인 대기 / 반려 / 비활성
 * 반려 = 승인 전에 총괄이 돌려보낸 등록 요청(rejected_at이 있음). 담당자가 고쳐 다시 요청하면 승인 대기로 돌아간다.
 */
export function commStatus(comm: { active: boolean; approved: boolean; rejected?: boolean }): CommStatus {
  if (!comm.active) return "INACTIVE";
  if (comm.approved) return "ACTIVE";
  return comm.rejected ? "REJECTED" : "PENDING";
}

export const COMM_STATUS_LABEL: Record<CommStatus, string> = {
  ACTIVE: "운영 중",
  PENDING: "승인 대기",
  REJECTED: "반려",
  INACTIVE: "비활성",
};

/** 총괄의 승인·반려 가능 여부 (승인 대기일 때만). 가능하면 null */
export function decisionBlock(status: CommStatus): string | null {
  switch (status) {
    case "PENDING":
      return null;
    case "ACTIVE":
      return "이미 승인된 위원회입니다.";
    case "REJECTED":
      return "이미 반려된 위원회입니다. 담당자가 다시 요청하면 처리할 수 있습니다.";
    case "INACTIVE":
      return "비활성 위원회는 승인·반려할 수 없습니다.";
  }
}

/** 담당자의 승인 다시 요청 가능 여부 (반려일 때만). 가능하면 null */
export function resubmitBlock(status: CommStatus): string | null {
  switch (status) {
    case "REJECTED":
      return null;
    case "PENDING":
      return "이미 승인 대기 중입니다.";
    case "ACTIVE":
      return "이미 승인된 위원회입니다.";
    case "INACTIVE":
      return "비활성 위원회는 다시 요청할 수 없습니다.";
  }
}

/**
 * 비활성(폐지·운영 중단) 위원회의 위원 명부·회의내역 변경 잠금. 활성이면 null.
 * 위촉·해촉·연임·직위 변경·위촉 삭제·엑셀 일괄 등록·회의 등록/수정/삭제를 모두 막는다(조회는 된다).
 * 바꿔야 하면 위원회를 먼저 다시 활성화한다.
 */
export function inactiveCommLock(commActive: boolean): string | null {
  return commActive
    ? null
    : "비활성(폐지·운영 중단) 위원회는 위원·회의 정보를 바꿀 수 없습니다. 바꿔야 하면 먼저 위원회를 다시 활성화하세요.";
}
