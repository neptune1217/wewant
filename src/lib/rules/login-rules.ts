/**
 * 로그인 실패 잠금 규칙 (순수 함수)
 * 같은 아이디로 5번 연속 틀리면 잠근다. 시간이 지나도 저절로 풀리지 않고 총괄담당자가 풀어야 한다.
 * 중간에 한 번 맞게 로그인하면 실패 횟수는 0으로 돌아간다. 잠긴 계정은 비밀번호를 확인하지 않고 거부한다.
 */
export const MAX_LOGIN_FAILURES = 5;

export const LOCKED_ACCOUNT_MESSAGE =
  "비밀번호를 5번 연속 틀려 계정이 잠겼습니다. 총괄담당자에게 잠금 해제를 요청하세요.";

/** 로그인 시도 결과 → 새 실패 횟수와 이번에 잠글지 */
export function afterLoginAttempt(failedCount: number, success: boolean): { failedCount: number; lockNow: boolean } {
  if (success) return { failedCount: 0, lockNow: false };
  const next = failedCount + 1;
  return { failedCount: next, lockNow: next >= MAX_LOGIN_FAILURES };
}

export function isLocked(lockedAt: Date | null): boolean {
  return lockedAt !== null;
}
