/**
 * 상단 바 알림 (서버 전용) — 7일 안에 임기가 끝나거나 이미 지난 위원, 내가 처리할 열람 요청.
 * 범위는 홈 화면과 같다: 임기만료는 부서 계정은 본인 담당 위원회, 총괄은 전체 / 열람 요청은 처리 권한이 있는 것만.
 */
import "server-only";
import { prisma } from "@/lib/db";
import { isAdmin, todayKST, type CurrentUser } from "@/lib/permissions";
import { expiryAlerts } from "@/lib/rules/dashboard-rules";

export type NotificationItem = { id: string; kind: "EXPIRY" | "OVERDUE" | "ACCESS"; title: string; detail: string; href: string };

const ddayText = (d: number) => (d < 0 ? `만료 ${-d}일 지남` : d === 0 ? "오늘 만료" : `${d}일 남음`);

export async function loadNotifications(user: CurrentUser): Promise<NotificationItem[]> {
  const [appoints, reqs] = await Promise.all([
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
  return [...expiry, ...access];
}
