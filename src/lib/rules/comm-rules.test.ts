import { describe, expect, it } from "vitest";
import { RejectSchema } from "@/lib/validation/comm";
import {
  approvedOnCreate,
  checkCommCreate,
  checkCommUpdate,
  commStatus,
  decisionBlock,
  inactiveCommLock,
  resubmitBlock,
  capacityRangeError,
  defaultInstType,
  formatCapacity,
  isCountedComm,
  isUnderCapacity,
  legalBasisError,
} from "./comm-rules";
import { AUTH_ADMIN, AUTH_DEPT, type Actor } from "./permission-rules";

const admin: Actor = { userId: "u00001", authId: AUTH_ADMIN, active: true };
const deptA: Actor = { userId: "u00002", authId: AUTH_DEPT, active: true };
const deptB: Actor = { userId: "u00003", authId: AUTH_DEPT, active: true };
const inactiveDept: Actor = { userId: "u00002", authId: AUTH_DEPT, active: false };

describe("위원회 등록 허용 여부", () => {
  it("부서 계정은 본인을 담당자로 등록할 수 있다", () => {
    expect(checkCommCreate(deptA, { mngUserId: "u00002" })).toBeNull();
  });
  it("부서 계정은 다른 사람을 담당자로 등록할 수 없다", () => {
    expect(checkCommCreate(deptA, { mngUserId: "u00003" })).toMatch(/본인/);
  });
  it("총괄은 누구든 담당자로 지정할 수 있다", () => {
    expect(checkCommCreate(admin, { mngUserId: "u00003" })).toBeNull();
  });
  it("비활성 사용자는 등록할 수 없다", () => {
    expect(checkCommCreate(inactiveDept, { mngUserId: "u00002" })).toMatch(/권한/);
  });
});

describe("위원회 등록 시 승인 상태", () => {
  it("총괄이 등록하면 바로 승인", () => {
    expect(approvedOnCreate(admin)).toBe(true);
  });
  it("부서 계정이 등록하면 승인 대기", () => {
    expect(approvedOnCreate(deptA)).toBe(false);
  });
});

describe("위원회 수정 허용 여부 — 담당자 한 사람 + 총괄", () => {
  const commA = { mngUserId: "u00002" };

  it("담당자 본인은 수정 가능 (담당자 그대로)", () => {
    expect(checkCommUpdate(deptA, commA, { mngUserId: "u00002" })).toBeNull();
  });
  it("담당자가 아닌 부서 계정은 수정 불가", () => {
    expect(checkCommUpdate(deptB, commA, { mngUserId: "u00002" })).toMatch(/권한/);
  });
  it("담당자 본인도 담당자를 바꿀 수는 없다 (인계는 총괄)", () => {
    expect(checkCommUpdate(deptA, commA, { mngUserId: "u00003" })).toMatch(/총괄/);
  });
  it("담당자가 아닌 계정이 담당자를 자기로 바꾸려 해도 불가", () => {
    expect(checkCommUpdate(deptB, commA, { mngUserId: "u00003" })).toMatch(/권한/);
  });
  it("총괄은 수정과 담당자 변경 모두 가능", () => {
    expect(checkCommUpdate(admin, commA, { mngUserId: "u00003" })).toBeNull();
  });
  it("비활성 사용자는 본인 담당이어도 불가", () => {
    expect(checkCommUpdate(inactiveDept, commA, { mngUserId: "u00002" })).toMatch(/권한/);
  });
});

describe("설치근거별 근거 이름 입력", () => {
  it("법령이면 근거법령명 필수", () => {
    expect(legalBasisError("LAW", null, "조례명")).toEqual({
      field: "legal_1",
      message: expect.stringMatching(/근거법령명/),
    });
    expect(legalBasisError("LAW", "법령명", null)).toBeNull();
  });
  it("조례·규칙·훈령이면 근거 자치법규명 필수", () => {
    for (const basis of ["ORDINANCE", "RULE", "DIRECTIVE"] as const) {
      expect(legalBasisError(basis, "법령명", null)).toEqual({
        field: "legal_2",
        message: expect.stringMatching(/근거 자치법규명/),
      });
      expect(legalBasisError(basis, null, "자치법규명")).toBeNull();
    }
  });
  it("기타면 둘 다 비워도 된다", () => {
    expect(legalBasisError("ETC", null, null)).toBeNull();
    expect(legalBasisError("ETC", "법령명", null)).toBeNull();
  });
});

describe("설치유형 기본값 (기존 위원회 채움·예시 데이터용)", () => {
  it("설치근거가 법령이면 강행, 나머지는 임의", () => {
    expect(defaultInstType("LAW")).toBe("MANDATORY");
    for (const basis of ["ORDINANCE", "RULE", "DIRECTIVE", "ETC"] as const) {
      expect(defaultInstType(basis)).toBe("OPTIONAL");
    }
  });
});

describe("정원 — 한 숫자 또는 범위", () => {
  it("고정 정원(최소 없음)은 문제없음", () => {
    expect(capacityRangeError(null, 10)).toBeNull();
  });
  it("범위는 최소가 최대보다 작아야 한다", () => {
    expect(capacityRangeError(6, 12)).toBeNull();
    expect(capacityRangeError(12, 12)).toMatch(/작아야/);
    expect(capacityRangeError(13, 12)).toMatch(/작아야/);
  });
  it("표시: 고정은 10명, 범위는 6~12명", () => {
    expect(formatCapacity(null, 10)).toBe("10명");
    expect(formatCapacity(6, 12)).toBe("6~12명");
  });
  it("정원 미달: 범위 정원이고 현원이 최소보다 적을 때만", () => {
    expect(isUnderCapacity(5, 6)).toBe(true);
    expect(isUnderCapacity(6, 6)).toBe(false);
    expect(isUnderCapacity(0, null)).toBe(false);
  });
});

describe("집계(통계·중복위촉 등) 포함 여부 — 활성이면서 승인된 위원회만", () => {
  it("활성 + 승인 → 포함", () => {
    expect(isCountedComm({ active: true, approved: true })).toBe(true);
  });
  it("승인 대기 → 제외", () => {
    expect(isCountedComm({ active: true, approved: false })).toBe(false);
  });
  it("비활성 → 제외", () => {
    expect(isCountedComm({ active: false, approved: true })).toBe(false);
  });
});

describe("위원회 상태 표시값", () => {
  it("운영 중 / 승인 대기 / 비활성", () => {
    expect(commStatus({ active: true, approved: true })).toBe("ACTIVE");
    expect(commStatus({ active: true, approved: false })).toBe("PENDING");
    expect(commStatus({ active: false, approved: true })).toBe("INACTIVE");
    expect(commStatus({ active: false, approved: false })).toBe("INACTIVE");
  });

  it("반려: 활성 + 미승인 + 반려 기록 있음. 비활성이면 비활성이 먼저", () => {
    expect(commStatus({ active: true, approved: false, rejected: true })).toBe("REJECTED");
    expect(commStatus({ active: true, approved: false, rejected: false })).toBe("PENDING");
    expect(commStatus({ active: false, approved: false, rejected: true })).toBe("INACTIVE");
    // 승인됐다면 예전 반려 기록이 남아 있어도 운영 중
    expect(commStatus({ active: true, approved: true, rejected: true })).toBe("ACTIVE");
  });
});

describe("등록 승인 요청 처리 — 승인·반려는 승인 대기일 때만, 다시 요청은 반려일 때만", () => {
  it("승인·반려", () => {
    expect(decisionBlock("PENDING")).toBeNull();
    expect(decisionBlock("ACTIVE")).toMatch(/이미 승인/);
    expect(decisionBlock("REJECTED")).toMatch(/반려/);
    expect(decisionBlock("INACTIVE")).toMatch(/비활성/);
  });
  it("다시 요청", () => {
    expect(resubmitBlock("REJECTED")).toBeNull();
    expect(resubmitBlock("PENDING")).toMatch(/승인 대기/);
    expect(resubmitBlock("ACTIVE")).toMatch(/이미 승인/);
    expect(resubmitBlock("INACTIVE")).toMatch(/비활성/);
  });
  it("반려 사유는 필수, 200자 이하", () => {
    expect(RejectSchema.safeParse({ reject_reason: "  " }).success).toBe(false);
    expect(RejectSchema.safeParse({ reject_reason: "가".repeat(201) }).success).toBe(false);
    expect(RejectSchema.parse({ reject_reason: " 근거 법령명이 빠졌습니다. " }).reject_reason).toBe("근거 법령명이 빠졌습니다.");
  });
});

describe("비활성(폐지·운영 중단) 위원회는 위원·회의 정보를 바꿀 수 없다", () => {
  it("활성이면 막지 않는다", () => {
    expect(inactiveCommLock(true)).toBeNull();
  });
  it("비활성이면 이유와 함께 막는다", () => {
    expect(inactiveCommLock(false)).toMatch(/비활성.*다시 활성화/);
  });
});
