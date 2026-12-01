/**
 * 상단 바 알림 (서버 전용) — 7일 안에 임기가 끝나거나 이미 지난 위원, 내가 처리할 열람 요청,
 * (총괄만) 승인을 기다리는 위원회 등록, (담당자) 반려된 내 위원회 등록.
 * 범위는 홈 화면과 같다: 임기만료는 부서 계정은 본인 담당 위원회, 총괄은 전체 / 열람 요청은 처리 권한이 있는 것만.
 */
import "server-only";
import { prisma } from "@/lib/db";
import { isAdmin, todayKST, type CurrentUser } from "@/lib/permissions";
import { expiryAlerts } from "@/lib/rules/dashboard-rules";

export type NotificationItem = {
  id: string;
  kind: "APPROVAL" | "REJECTED" | "EXPIRY" | "OVERDUE" | "ACCESS";
  title: string;
  detail: string;
  href: string;
};

/** 승인 대기 위원회 (총괄만 승인할 수 있다). 비활성·반려된 것은 뺀다. 홈 화면도 같은 조건을 쓴다 */
export async function loadPendingComms(user: CurrentUser) {
  if (!isAdmin(user)) return [];
  return prisma.tB_Comm.findMany({
    where: { comm_approved: false, comm_activ: true, rejected_at: null },
    select: {
      comm_id: true,
      comm_name: true,
      created_at: true,
      dept: { select: { dept_name: true } },
      mng_user: { select: { user_name: true } },
    },
    orderBy: { created_at: "asc" },
  });
}

const ddayText = (d: number) => (d < 0 ? `만료 ${-d}일 지남` : d === 0 ? "오늘 만료" : `${d}일 남음`);

/** 반려된 내 담당 위원회 (담당자가 고쳐 다시 요청하거나 삭제할 때까지). 홈 화면도 같은 조건을 쓴다 */
export async function loadMyRejectedComms(user: CurrentUser) {
  return prisma.tB_Comm.findMany({
    where: { mng_user_id: user.userId, comm_approved: false, comm_activ: true, rejected_at: { not: null } },
    select: {
      comm_id: true,
      comm_name: true,
      reject_reason: true,
      rejected_at: true,
      rejecter: { select: { user_name: true } },
    },
    orderBy: { rejected_at: "desc" },
  });
}

export async function loadNotifications(user: CurrentUser): Promise<NotificationItem[]> {
  const [pendingComms, rejectedComms, appoints, reqs] = await Promise.all([
    loadPendingComms(user),
    loadMyRejectedComms(user),
    prisma.tB_Appoint.findMany({
      where: {
        appoint_activ: true,
        appoint_type: "APPOINTED",
        expire_due: { not: null, lte: new Date(todayKST().getTime() + 7 * 86_400_000) },
        comm: { comm_activ: true, ...(isAdmin(user) ? {} : { mng_user_id: user.userId }) },
      },
      select: {
        appoint_id: true,
        appoint_type: true,
        appoint_activ: true,
        expire_due: true,
        comm_id: true,
        comm: { select: { comm_name: true } },
        pos: { select: { person: { select: { person_name: true } } } },
      },
    }),
    prisma.tB_AccessReq.findMany({
      where: { req_status: "PENDING", ...(isAdmin(user) ? {} : { comm: { mng_user_id: user.userId } }) },
      select: { req_id: true, comm: { select: { comm_name: true } }, req_user: { select: { user_name: true } } },
      orderBy: { req_at: "asc" },
    }),
  ]);

  const expiry = expiryAlerts(
    appoints.map((a) => ({
      appointId: a.appoint_id,
      type: a.appoint_type,
      active: a.appoint_activ,
      expireDue: a.expire_due,
      commId: a.comm_id,
      commName: a.comm.comm_name,
      name: a.pos.person.person_name,
    })),
    todayKST(),
  ).map<NotificationItem>((a) => ({
    id: a.appointId,
    kind: a.level === "OVERDUE" ? "OVERDUE" : "EXPIRY",
    title: `${a.name} — ${ddayText(a.dday)}`,
    detail: a.commName,
    href: `/committees/${a.commId}`,
  }));

  const access = reqs.map<NotificationItem>((r) => ({
    id: r.req_id,
    kind: "ACCESS",
    title: `${r.req_user.user_name} 님의 열람 요청`,
    detail: r.comm.comm_name,
    href: "/#access-inbox",
  }));
  const approvals = pendingComms.map<NotificationItem>((c) => ({
    id: c.comm_id,
    kind: "APPROVAL",
    title: `위원회 등록 승인 요청 — ${c.comm_name}`,
    detail: `${c.dept.dept_name} · 담당 ${c.mng_user.user_name}`,
    href: `/committees/${c.comm_id}`,
  }));
  const rejections = rejectedComms.map<NotificationItem>((c) => ({
    id: c.comm_id,
    kind: "REJECTED",
    title: `위원회 등록 반려 — ${c.comm_name}`,
    detail: `사유: ${c.reject_reason ?? ""}`,
    href: `/committees/${c.comm_id}`,
  }));
  return [...approvals, ...rejections, ...expiry, ...access];
}
