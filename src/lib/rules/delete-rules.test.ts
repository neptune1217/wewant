import { describe, expect, it } from "vitest";
import { appointDeletePlan, commDeleteBlock, orphanCleanup, type ChainAppoint } from "./delete-rules";
import { parseDate } from "./term";

const d = parseDate;
const a = (over: Partial<ChainAppoint> & { appointId: string }): ChainAppoint => ({
  kind: "NEW",
  start: d("2026-01-01")!,
  active: true,
  endReason: null,
  ...over,
});

describe("위촉 건 삭제(잘못 입력) — 가장 최근 건만", () => {
  it("신규 위촉 한 건뿐이면 삭제 가능, 되살릴 건 없음", () => {
    expect(appointDeletePlan([a({ appointId: "t1" })], "t1")).toEqual({ restoreId: null });
  });

  it("뒤에 이어진 건(연임 등)이 있으면 삭제할 수 없다", () => {
    const chain = [
      a({ appointId: "t1", active: false, endReason: "EXPIRED" }),
      a({ appointId: "t2", kind: "REAPPOINT", start: d("2028-01-01")! }),
    ];
    expect(appointDeletePlan(chain, "t1")).toEqual({ error: expect.stringMatching(/최근/) });
  });

  it("연임 건을 지우면 바로 앞 건(임기만료로 끝난 건)을 재임 중으로 되살린다", () => {
    const chain = [
      a({ appointId: "t2", kind: "REAPPOINT", start: d("2028-01-01")! }),
      a({ appointId: "t1", active: false, endReason: "EXPIRED" }),
    ];
    expect(appointDeletePlan(chain, "t2")).toEqual({ restoreId: "t1" });
  });

  it("직위변경 건을 지우면 바로 앞 건(직위변경으로 끝난 건)을 되살린다", () => {
    const chain = [
      a({ appointId: "t1", active: false, endReason: "POS_CHANGE" }),
      a({ appointId: "t2", kind: "POS_CHANGE", start: d("2026-06-01")! }),
    ];
    expect(appointDeletePlan(chain, "t2")).toEqual({ restoreId: "t1" });
  });

  it("앞 건이 다른 사유(사임 등)로 끝났으면 되살리지 않는다", () => {
    const chain = [
      a({ appointId: "t1", active: false, endReason: "RESIGNED" }),
      a({ appointId: "t2", kind: "REAPPOINT", start: d("2028-01-01")! }),
    ];
    expect(appointDeletePlan(chain, "t2")).toEqual({ restoreId: null });
  });

  it("공백 후 신규 위촉된 건을 지우면 예전 건은 그대로 둔다", () => {
    const chain = [
      a({ appointId: "t1", active: false, endReason: "EXPIRED" }),
      a({ appointId: "t2", kind: "NEW", start: d("2032-01-01")! }),
    ];
    expect(appointDeletePlan(chain, "t2")).toEqual({ restoreId: null });
  });

  it("같은 날 시작한 건은 고유코드 순서로 판단한다", () => {
    const chain = [
      a({ appointId: "t1", active: false, endReason: "POS_CHANGE" }),
      a({ appointId: "t2", kind: "POS_CHANGE" }),
    ];
    expect(appointDeletePlan(chain, "t1")).toEqual({ error: expect.any(String) });
    expect(appointDeletePlan(chain, "t2")).toEqual({ restoreId: "t1" });
  });

  it("목록에 없는 건이면 오류", () => {
    expect(appointDeletePlan([a({ appointId: "t1" })], "t9")).toEqual({ error: expect.any(String) });
  });
});

describe("위촉 건 삭제 후 남은 소속직위·인물 정리", () => {
  it("소속직위를 가리키는 건이 없으면 소속직위를 지운다", () => {
    expect(orphanCleanup({ posRefs: 0, personRefs: 2 })).toEqual({ deletePos: true, deletePerson: false });
  });
  it("인물에게 남은 위촉 건이 하나도 없으면 인물(과 소속직위 전부)도 지운다", () => {
    expect(orphanCleanup({ posRefs: 0, personRefs: 0 })).toEqual({ deletePos: true, deletePerson: true });
  });
  it("다른 건이 쓰는 소속직위는 남긴다", () => {
    expect(orphanCleanup({ posRefs: 1, personRefs: 1 })).toEqual({ deletePos: false, deletePerson: false });
  });
});

describe("위원회 삭제(잘못 입력) — 위촉 기록이 하나도 없을 때만", () => {
  it("위촉 기록이 없으면 삭제 가능", () => {
    expect(commDeleteBlock(0)).toBeNull();
  });
  it("해촉 건을 포함해 위촉 기록이 있으면 비활성화만", () => {
    expect(commDeleteBlock(1)).toMatch(/비활성화/);
  });
  it("회의내역이 있으면 지울 수 없다 (실제로 운영된 위원회)", () => {
    expect(commDeleteBlock(0, 1)).toMatch(/회의내역/);
    expect(commDeleteBlock(0, 0)).toBeNull();
  });
});
