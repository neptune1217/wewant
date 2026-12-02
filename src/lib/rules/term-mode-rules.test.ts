import { describe, expect, it } from "vitest";
import { parseDate } from "./term";
import {
  inExpiryAlerts,
  meetingAppointError,
  reappointBlock,
  resolveExpireDueByMode,
  reappointLabel,
  termModeLabel,
} from "./term-mode-rules";

const d = parseDate;

describe("임기 방식별 만료 예정일", () => {
  it("당연직은 어느 방식이든 만료 예정일이 없다", () => {
    for (const mode of ["FIXED", "NONE", "PER_MEETING"] as const) {
      expect(resolveExpireDueByMode({ mode, appointType: "EX_OFFICIO", start: d("2026-03-01")!, termYr: 2 })).toEqual({
        expireDue: null,
      });
    }
  });

  it("고정 임기: 지금처럼 위촉일 + 임기 − 1일, 직접 입력하면 그 값", () => {
    expect(resolveExpireDueByMode({ mode: "FIXED", appointType: "APPOINTED", start: d("2026-03-01")!, termYr: 2 })).toEqual({
      expireDue: d("2028-02-29"),
    });
    expect(
      resolveExpireDueByMode({
        mode: "FIXED",
        appointType: "APPOINTED",
        start: d("2026-03-01")!,
        termYr: 2,
        manual: d("2027-06-30"),
      }),
    ).toEqual({ expireDue: d("2027-06-30") });
  });

  it("고정 임기인데 임기년수가 없으면 오류", () => {
    expect(
      resolveExpireDueByMode({ mode: "FIXED", appointType: "APPOINTED", start: d("2026-03-01")!, termYr: null }),
    ).toEqual({ error: expect.stringMatching(/임기/) });
  });

  it("임기 없음: 위촉직이어도 계산하지 않는다(직접 넣은 값만)", () => {
    expect(resolveExpireDueByMode({ mode: "NONE", appointType: "APPOINTED", start: d("2026-03-01")!, termYr: null })).toEqual({
      expireDue: null,
    });
    expect(
      resolveExpireDueByMode({
        mode: "NONE",
        appointType: "APPOINTED",
        start: d("2026-03-01")!,
        termYr: null,
        manual: d("2026-12-31"),
      }),
    ).toEqual({ expireDue: d("2026-12-31") });
  });

  it("회의별 위촉: 심의 종료일을 넣지 않으면 위촉일(회의일)과 같은 날, 며칠 뒤도 가능", () => {
    expect(
      resolveExpireDueByMode({ mode: "PER_MEETING", appointType: "APPOINTED", start: d("2026-05-10")!, termYr: null }),
    ).toEqual({ expireDue: d("2026-05-10") });
    expect(
      resolveExpireDueByMode({
        mode: "PER_MEETING",
        appointType: "APPOINTED",
        start: d("2026-05-10")!,
        termYr: null,
        manual: d("2026-05-17"),
      }),
    ).toEqual({ expireDue: d("2026-05-17") });
  });

  it("직접 넣은 날짜가 위촉일보다 이르면 오류 (모든 방식)", () => {
    for (const mode of ["FIXED", "NONE", "PER_MEETING"] as const) {
      expect(
        resolveExpireDueByMode({
          mode,
          appointType: "APPOINTED",
          start: d("2026-05-10")!,
          termYr: 2,
          manual: d("2026-05-09"),
        }),
      ).toEqual({ error: expect.any(String) });
    }
  });
});

describe("연임은 고정 임기 위원회만", () => {
  it("고정 임기면 막지 않는다", () => {
    expect(reappointBlock("FIXED")).toBeNull();
  });
  it("임기 없음·회의별 위촉은 연임하지 않는다", () => {
    expect(reappointBlock("NONE")).toMatch(/연임/);
    expect(reappointBlock("PER_MEETING")).toMatch(/연임/);
  });
});

describe("임기만료 알림 대상", () => {
  it("회의별 위촉 위원회는 알림에서 뺀다 (회의 종료 일괄 해촉으로 처리)", () => {
    expect(inExpiryAlerts("FIXED")).toBe(true);
    expect(inExpiryAlerts("NONE")).toBe(true);
    expect(inExpiryAlerts("PER_MEETING")).toBe(false);
  });
});

describe("회의별 위촉은 어느 회의 때문인지 꼭 고른다", () => {
  it("회의별 위원회의 위촉직은 회의 필수", () => {
    expect(meetingAppointError("PER_MEETING", "APPOINTED", null)).toMatch(/회의/);
    expect(meetingAppointError("PER_MEETING", "APPOINTED", "m00001")).toBeNull();
  });
  it("당연직이나 다른 방식이면 회의를 묻지 않는다", () => {
    expect(meetingAppointError("PER_MEETING", "EX_OFFICIO", null)).toBeNull();
    expect(meetingAppointError("FIXED", "APPOINTED", null)).toBeNull();
  });
});

describe("임기 표시", () => {
  it("방식별 문구", () => {
    expect(termModeLabel("FIXED", 2)).toBe("2년");
    expect(termModeLabel("NONE", null)).toBe("임기 없음 (무기한)");
    expect(termModeLabel("PER_MEETING", null)).toBe("회의별 위촉 (안건 심의가 끝나면 해촉)");
  });
});

describe("임기 없음(무기한)은 위촉직도 만료 예정일 없이", () => {
  it("위촉직을 넣어도 막거나 경고하지 않고 만료 예정일은 비운다", () => {
    expect(resolveExpireDueByMode({ mode: "NONE", appointType: "APPOINTED", start: d("2026-03-01")!, termYr: null })).toEqual({
      expireDue: null,
    });
  });
});

describe("연임 가능횟수 표시", () => {
  it("고정 임기: 숫자·연임 불가·제한 없음", () => {
    expect(reappointLabel("FIXED", 2)).toBe("2회");
    expect(reappointLabel("FIXED", 0)).toBe("연임 불가");
    expect(reappointLabel("FIXED", null)).toBe("제한 없음");
  });
  it("임기 없음·회의별 위촉은 해당 없음", () => {
    expect(reappointLabel("NONE", null)).toBe("해당 없음");
    expect(reappointLabel("PER_MEETING", null)).toBe("해당 없음");
  });
});
