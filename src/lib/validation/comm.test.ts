import { describe, expect, it } from "vitest";
import { CommSchema } from "./comm";

const base = {
  comm_name: "가상시험위원회",
  dept_id: "d00012",
  mng_user_id: "u00001",
  inst_basis: "ETC",
  inst_type: "OPTIONAL",
  op_type: "STANDING",
  member_cap: "10",
};

describe("위원회 입력 — 임기 방식", () => {
  it("고정 임기(기본값)는 임기년수·연임 가능횟수가 필수", () => {
    const r = CommSchema.safeParse({ ...base, term_yr: "", reappoint_num: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["term_yr", "reappoint_num"]));
    const ok = CommSchema.parse({ ...base, term_mode: "FIXED", term_yr: "2", reappoint_num: "1" });
    expect([ok.term_mode, ok.term_yr, ok.reappoint_num]).toEqual(["FIXED", 2, 1]);
  });

  it("임기 없음·회의별 위촉은 임기 칸을 받지 않고 비운다(null)", () => {
    for (const mode of ["NONE", "PER_MEETING"]) {
      const r = CommSchema.parse({ ...base, term_mode: mode, term_yr: "", reappoint_num: "" });
      expect([r.term_mode, r.term_yr, r.reappoint_num]).toEqual([mode, null, null]);
      // 값이 남아 있어도 저장하지 않는다
      const r2 = CommSchema.parse({ ...base, term_mode: mode, term_yr: "3", reappoint_num: "2" });
      expect([r2.term_yr, r2.reappoint_num]).toEqual([null, null]);
    }
  });

  it("알 수 없는 임기 방식은 거부", () => {
    expect(CommSchema.safeParse({ ...base, term_mode: "WEEKLY", term_yr: "2", reappoint_num: "1" }).success).toBe(false);
  });
});

describe("위원회 입력 — 연임 제한", () => {
  it("횟수 지정(기본): 연임 가능횟수 필수, 0이면 연임 불가", () => {
    expect(CommSchema.safeParse({ ...base, term_yr: "2", reappoint_num: "" }).success).toBe(false);
    expect(CommSchema.parse({ ...base, term_yr: "2", reappoint_mode: "LIMITED", reappoint_num: "0" }).reappoint_num).toBe(0);
  });
  it("제한 없음: 연임 가능횟수를 비워 저장(null)", () => {
    const r = CommSchema.parse({ ...base, term_yr: "2", reappoint_mode: "UNLIMITED", reappoint_num: "" });
    expect([r.term_yr, r.reappoint_num]).toEqual([2, null]);
    expect(r).not.toHaveProperty("reappoint_mode");
    // 숫자가 남아 있어도 저장하지 않는다
    expect(CommSchema.parse({ ...base, term_yr: "2", reappoint_mode: "UNLIMITED", reappoint_num: "5" }).reappoint_num).toBeNull();
  });
});
