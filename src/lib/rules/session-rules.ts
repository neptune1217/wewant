/**
 * 세션 만료 규칙 (순수 함수)
 * - 마지막 사용 후 30분이 되면 만료(미사용)
 * - 계속 쓰더라도 로그인 후 8시간이 되면 만료
 * - 마지막 사용 시각은 1분에 한 번만 DB에 기록한다(쓰기 줄이기)
 */
export const IDLE_MINUTES = 30;
export const MAX_SESSION_HOURS = 8;
export const TOUCH_INTERVAL_SECONDS = 60;

export type SessionState = "ACTIVE" | "IDLE" | "MAX";

export function sessionState(input: { createdAt: Date; lastActiveAt: Date; now: Date }): SessionState {
  const now = input.now.getTime();
  if (now - input.createdAt.getTime() >= MAX_SESSION_HOURS * 3_600_000) return "MAX";
  if (now - input.lastActiveAt.getTime() >= IDLE_MINUTES * 60_000) return "IDLE";
  return "ACTIVE";
}

export function shouldTouch(lastActiveAt: Date, now: Date): boolean {
  return now.getTime() - lastActiveAt.getTime() >= TOUCH_INTERVAL_SECONDS * 1000;
}
