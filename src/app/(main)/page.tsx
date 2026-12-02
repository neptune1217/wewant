import { PageHeader } from "@/components/page-header";
import { loadDashboard } from "@/lib/dashboard";
import { prisma } from "@/lib/db";
import { loadMyRejectedComms, loadPendingComms } from "@/lib/notifications";
import { isAdmin, requireUser, todayKST } from "@/lib/permissions";
import { accessStatus } from "@/lib/rules/access-rules";
import { formatDate } from "@/lib/rules/term";
import { MyRequests, type MyReqRow } from "./access-inbox";
import { ExpiryAlerts } from "./expiry-alerts";
import { HomeSummary } from "./home-summary";
import { TodoPanel, type ApprovalRow, type InboxRow, type RejectedRow } from "./todo-panel";

/** 날짜·시각을 한국 시간 YYYY-MM-DD로 */
const kstDate = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

/** 홈 — 처리할 일(승인·열람 요청·반려), 임기만료 예정, 내 열람 요청, 내 담당 위원회(구성·올해 회의 실적) */
export default async function HomePage() {
  const user = await requireUser();
  const today = todayKST();

  const [dashboard, pending, myReqs, pendingComms, rejectedComms] = await Promise.all([
    loadDashboard(user),
    // 처리할 요청: 담당자는 본인 담당 위원회, 총괄은 전체
    prisma.tB_AccessReq.findMany({
      where: { req_status: "PENDING", ...(isAdmin(user) ? {} : { comm: { mng_user_id: user.userId } }) },
      include: {
        comm: { select: { comm_id: true, comm_name: true } },
        req_user: { select: { user_name: true, dept: { select: { dept_name: true } } } },
      },
      orderBy: { req_at: "asc" },
    }),
    prisma.tB_AccessReq.findMany({
      where: { req_user_id: user.userId },
      include: { comm: { select: { comm_id: true, comm_name: true } } },
      orderBy: { req_at: "desc" },
      take: 20,
    }),
    loadPendingComms(user),
    loadMyRejectedComms(user),
  ]);

  const inbox: InboxRow[] = pending.map((r) => ({
    reqId: r.req_id,
    commId: r.comm.comm_id,
    commName: r.comm.comm_name,
    requester: `${r.req_user.user_name}(${r.req_user.dept.dept_name})`,
    reason: r.req_reason,
    reqAt: kstDate(r.req_at),
  }));
  const mine: MyReqRow[] = myReqs.map((r) => {
    const s = accessStatus(
      [{ reqId: r.req_id, status: r.req_status, reqAt: r.req_at, viewUntil: r.view_until }],
      today,
    );
    return {
      reqId: r.req_id,
      commId: r.comm.comm_id,
      commName: r.comm.comm_name,
      reqAt: kstDate(r.req_at),
      kind: s.kind,
      viewUntil: s.viewUntil ? formatDate(s.viewUntil) : null,
    };
  });

  const approvals: ApprovalRow[] = pendingComms.map((c) => ({
    commId: c.comm_id,
    commName: c.comm_name,
    deptName: c.dept.dept_name,
    mngName: c.mng_user.user_name,
    createdAt: kstDate(c.created_at),
  }));
  const rejected: RejectedRow[] = rejectedComms.map((c) => ({
    commId: c.comm_id,
    commName: c.comm_name,
    reason: c.reject_reason ?? "",
    rejecter: c.rejecter?.user_name ?? "총괄담당자",
    rejectedAt: c.rejected_at ? kstDate(c.rejected_at) : "",
  }));

  // 중요한 순서: ① 처리할 일 → ② 임기만료 예정 · 내 열람 요청 → ③ 내 담당 위원회(구성·올해 회의 실적)
  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        title={`안녕하세요, ${user.name}님`}
        description={
          isAdmin(user)
            ? "총괄담당자 계정입니다. 모든 위원회를 관리할 수 있습니다."
            : "부서 담당자 계정입니다. 본인이 담당자로 지정된 위원회를 관리할 수 있습니다."
        }
      />

      <TodoPanel approvals={approvals} inbox={inbox} rejected={rejected} />

      <div className="grid items-stretch gap-5 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <ExpiryAlerts alerts={dashboard.alerts} />
        </div>
        <MyRequests mine={mine} />
      </div>

      <HomeSummary data={dashboard} year={today.getUTCFullYear()} />
    </section>
  );
}
