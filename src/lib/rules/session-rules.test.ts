import { describe, expect, it } from "vitest";
import { IDLE_MINUTES, MAX_SESSION_HOURS, sessionState, shouldTouch, TOUCH_INTERVAL_SECONDS } from "./session-rules";

const t0 = new Date("2026-12-01T09:00:00Z");
const after = (min: number) => new Date(t0.getTime() + min * 60_000);

describe("세션 만료 (30분 미사용, 최대 8시간)", () => {
  it("기준값", () => {
    expect([IDLE_MINUTES, MAX_SESSION_HOURS, TOUCH_INTERVAL_SECONDS]).toEqual([30, 8, 60]);
  });
  it("마지막 사용 후 29분 59초까지는 그대로", () => {
    expect(sessionState({ createdAt: t0, lastActiveAt: t0, now: new Date(after(30).getTime() - 1000) })).toBe("ACTIVE");
  });
  it("마지막 사용 후 30분이 되면 만료(미사용)", () => {
    expect(sessionState({ createdAt: t0, lastActiveAt: t0, now: after(30) })).toBe("IDLE");
  });
  it("계속 쓰고 있어도 로그인 후 8시간이면 만료", () => {
    expect(sessionState({ createdAt: t0, lastActiveAt: after(479), now: after(480) })).toBe("MAX");
    expect(sessionState({ createdAt: t0, lastActiveAt: after(478), now: after(479) })).toBe("ACTIVE");
  });
  it("두 조건이 겹치면 최대 시간 만료를 먼저", () => {
    expect(sessionState({ createdAt: t0, lastActiveAt: t0, now: after(600) })).toBe("MAX");
  });
});

describe("사용 시각 기록은 1분에 한 번만", () => {
  it("1분 미만이면 기록하지 않는다", () => {
    expect(shouldTouch(t0, new Date(t0.getTime() + 59_000))).toBe(false);
  });
  it("1분 이상이면 기록", () => {
    expect(shouldTouch(t0, after(1))).toBe(true);
  });
});
