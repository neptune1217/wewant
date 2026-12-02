/**
 * 권한 관문 — 모든 Server Action·Route Handler·화면은 이 파일을 거친다. (CLAUDE.md 규칙 1)
 *
 * - requireUser(): 로그인 세션 확인 → 현재 사용자 반환. 없으면 로그인 화면으로 보낸다.
 *   30분 동안 쓰지 않았거나 로그인 후 8시간이 지난 세션은 지우고 로그인 화면으로 보낸다 (rules/session-rules.ts).
 * - requireAdmin(): 총괄(r01)만 통과.
 * - assertPermission(): 판정 결과가 false면 PermissionError를 던진다.
 * - 판정 규칙(canEditComm 등)은 rules/permission-rules.ts의 순수 함수를 그대로 다시 내보낸다.
 */
import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { accessStatus } from "@/lib/rules/access-rules";
import { sessionState, shouldTouch, type SessionState } from "@/lib/rules/session-rules";
import {
  canEditComm,
  canViewCommDetail,
  isAdmin,
  type AccessGrant,
  type Actor,
} from "@/lib/rules/permission-rules";

export * from "@/lib/rules/permission-rules";

/** 권한이 없을 때 던지는 오류. 화면에는 message를 그대로 보여 줘도 된다. */
export class PermissionError extends Error {
  constructor(message = "이 작업을 할 권한이 없습니다.") {
    super(message);
    this.name = "PermissionError";
  }
}

export type CurrentUser = Actor & {
  loginId: string;
  name: string;
  deptId: string;
  deptName: string;
  authName: string;
  phone: string;
  mustChangePw: boolean;
  lastLoginAt: Date | null;
};

/** Next.js가 링크 화면을 미리 불러오는 요청인지 */
function isPrefetch(h: Headers): boolean {
  return h.has("next-router-prefetch") || h.get("purpose") === "prefetch" || h.get("sec-purpose")?.includes("prefetch") === true;
}

type SessionCheck = { user: CurrentUser | null; expired: Exclude<SessionState, "ACTIVE"> | null };

/**
 * 세션 확인 (한 요청 안에서는 한 번만 DB 조회).
 * - 세션이 없거나 사용자가 없으면 user = null
 * - 30분 미사용·8시간 초과면 그 세션을 지우고 expired에 이유를 담는다
 * - 비활성 사용자는 세션을 모두 지운다
 * - 쓰고 있으면 마지막 사용 시각(TB_Session.updated_at)을 1분에 한 번 기록한다
 *   (touch = false면 기록하지 않고 만료 세션도 지우지 않는다 — 알림 자동 갱신처럼 사람이 쓰지 않아도
 *    오는 요청이 30분 미사용 로그아웃을 막거나, 로그아웃 이유 안내를 가로채지 않도록)
 */
const checkSession = cache(async (touchRequested: boolean): Promise<SessionCheck> => {
  const h = await headers();
  // 화면이 링크를 미리 불러오는 요청(prefetch)도 사람이 쓴 것이 아니므로 사용 시각을 바꾸거나 세션을 지우지 않는다.
  // (미리 불러오기가 만료 세션을 먼저 지우면 다음 화면에서 "30분 미사용" 안내를 보여 줄 수 없다)
  const touch = touchRequested && !isPrefetch(h);
  const session = await auth.api.getSession({ headers: h });
  if (!session) return { user: null, expired: null };

  const now = new Date();
  const s = session.session;
  const state = sessionState({ createdAt: s.createdAt, lastActiveAt: s.updatedAt, now });
  if (state !== "ACTIVE") {
    // 자동 요청(touch = false)은 만료된 세션을 지우지 않는다. 지우면 다음 화면에서
    // "30분 미사용으로 로그아웃" 같은 이유를 보여 줄 수 없다 → 정리는 사람이 연 다음 화면이 한다
    if (touch) await prisma.tB_Session.deleteMany({ where: { id: s.id } });
    return { user: null, expired: state };
  }
  if (touch && shouldTouch(s.updatedAt, now)) {
    await prisma.tB_Session.updateMany({ where: { id: s.id }, data: { updated_at: now } });
  }

  const user = await prisma.tB_User.findUnique({
    where: { id: session.user.id },
    include: { dept: true, auth: true },
  });
  if (!user) return { user: null, expired: null };

  if (!user.user_activ) {
    // 로그인 중에 비활성화된 경우: 남은 세션을 모두 끊는다
    await prisma.tB_Session.deleteMany({ where: { user_id: user.id } });
    return { user: null, expired: null };
  }

  return {
    expired: null,
    user: {
      userId: user.id,
      authId: user.auth_id,
      active: user.user_activ,
      loginId: user.login_id,
      name: user.user_name,
      deptId: user.dept_id,
      deptName: user.dept.dept_name,
      authName: user.auth.auth_name,
      phone: user.phone,
      mustChangePw: user.must_change_pw,
      lastLoginAt: user.last_login_at,
    },
  };
});

/** 현재 사용자 (없거나 만료면 null) */
export async function getCurrentUser(): Promise<CurrentUser | null> {
  return (await checkSession(true)).user;
}

/**
 * 로그인한 사용자만 통과. 아니면 로그인 화면으로 이동.
 * 최초 비밀번호를 아직 바꾸지 않았으면 비밀번호 변경 화면으로 이동한다.
 * (비밀번호 변경 화면 자신은 allowPendingPasswordChange: true로 호출)
 */
export async function requireUser(
  options: {
    allowPendingPasswordChange?: boolean;
    /** false면 이 요청을 "사용"으로 치지 않는다 (자동 갱신 요청용). 기본 true */
    touch?: boolean;
  } = {},
): Promise<CurrentUser> {
  const { user, expired } = await checkSession(options.touch ?? true);
  if (!user) redirect(expired ? `/login?expired=${expired === "IDLE" ? "idle" : "max"}` : "/login");
  if (user.mustChangePw && !options.allowPendingPasswordChange) redirect("/change-password");
  return user;
}

/** 화면(page)용: 총괄(r01)만 통과. 부서 계정이면 접근 거부 화면으로 이동. */
export async function requireAdminPage(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!isAdmin(user)) redirect("/forbidden");
  return user;
}

/** 서버 동작용: 총괄(r01)만 통과. 부서 계정이면 PermissionError. */
export async function requireAdmin(): Promise<CurrentUser> {
  const user = await requireUser();
  if (!isAdmin(user)) throw new PermissionError("총괄담당자만 할 수 있습니다.");
  return user;
}

/** 오늘 날짜(한국 시간)를 시간 없는 날짜(UTC 자정)로 — 열람 기간 판정용 */
export function todayKST(): Date {
  const kst = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10);
  return new Date(`${kst}T00:00:00.000Z`);
}

/**
 * 위원회 하나에 대한 현재 사용자의 권한 (상세 화면용).
 * 위원회가 없으면 null. 열람 승인 건(TB_AccessReq)으로 타 담당자의 읽기 전용 열람을 판정한다.
 */
export async function getCommAccess(commId: string) {
  const user = await requireUser();
  const comm = await prisma.tB_Comm.findUnique({
    where: { comm_id: commId },
    include: {
      dept: { include: { parent: true } },
      mng_user: { include: { dept: true } },
      approver: true,
      rejecter: true,
      _count: { select: { appoints: { where: { appoint_activ: true } } } },
    },
  });
  if (!comm) return null;

  const ref = { mngUserId: comm.mng_user_id };
  const reqs = await prisma.tB_AccessReq.findMany({
    where: { comm_id: commId, req_user_id: user.userId },
    select: { req_id: true, req_user_id: true, req_status: true, req_at: true, view_until: true },
  });
  const grants: AccessGrant[] = reqs.map((r) => ({
    reqUserId: r.req_user_id,
    status: r.req_status,
    viewUntil: r.view_until,
  }));
  const today = todayKST();

  return {
    user,
    comm,
    canView: canViewCommDetail(user, ref, grants, today),
    canEdit: canEditComm(user, ref),
    /** 본인의 열람 요청 상태 (담당자·총괄이 아닐 때 화면 안내용) */
    myAccess: accessStatus(
      reqs.map((r) => ({ reqId: r.req_id, status: r.req_status, reqAt: r.req_at, viewUntil: r.view_until })),
      today,
    ),
  };
}

/** 권한 판정 결과가 false면 PermissionError를 던진다. */
export function assertPermission(allowed: boolean, message?: string): asserts allowed {
  if (!allowed) throw new PermissionError(message);
}
