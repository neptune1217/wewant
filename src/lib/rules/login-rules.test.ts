import { describe, expect, it } from "vitest";
import { afterLoginAttempt, isLocked, LOCKED_ACCOUNT_MESSAGE, MAX_LOGIN_FAILURES } from "./login-rules";

describe("로그인 실패 잠금 (5번 연속 실패 → 총괄이 풀 때까지 잠금)", () => {
  it("기준은 5번", () => {
    expect(MAX_LOGIN_FAILURES).toBe(5);
  });
  it("1~4번째 실패는 횟수만 늘어난다", () => {
    for (let n = 0; n < 4; n++) {
      expect(afterLoginAttempt(n, false)).toEqual({ failedCount: n + 1, lockNow: false });
    }
  });
  it("5번째 연속 실패에서 잠근다", () => {
    expect(afterLoginAttempt(4, false)).toEqual({ failedCount: 5, lockNow: true });
  });
  it("중간에 한 번 성공하면 0으로 되돌아간다", () => {
    expect(afterLoginAttempt(4, true)).toEqual({ failedCount: 0, lockNow: false });
  });
  it("잠김 여부는 잠긴 시각이 있는지로 판단 (시간이 지나도 저절로 풀리지 않음)", () => {
    expect(isLocked(null)).toBe(false);
    expect(isLocked(new Date("2020-01-01T00:00:00Z"))).toBe(true);
  });
  it("안내 문구", () => {
    expect(LOCKED_ACCOUNT_MESSAGE).toMatch(/총괄담당자/);
  });
});
