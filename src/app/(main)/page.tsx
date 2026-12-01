import { ClipboardCheck, Undo2 } from "lucide-react";
import Link from "next/link";
import { PageHeader, Panel } from "@/components/page-header";
import { buttonVariants } from "@/components/ui/button";
import { loadDashboard } from "@/lib/dashboard";
import { prisma } from "@/lib/db";
import { loadMyRejectedComms, loadPendingComms } from "@/lib/notifications";
import { isAdmin, requireUser, todayKST } from "@/lib/permissions";
import { accessStatus } from "@/lib/rules/access-rules";
import { formatDate } from "@/lib/rules/term";
import { cn } from "@/lib/utils";
import { ApprovalButtons } from "./committees/approval-dialogs";
import { AccessInbox, type InboxRow, type MyReqRow } from "./access-inbox";
import { ExpiryAlerts } from "./expiry-alerts";
import { HomeSummary } from "./home-summary";

/** 날짜·시각을 한국 시간 YYYY-MM-DD로 */
const kstDate = (d: Date) => d.toLocaleDateString("sv-SE", { timeZone: "Asia/Seoul" });

/** 홈 — (총괄) 위원회 승인 요청, 임기만료 알림, 위원회 구성 요약, 열람 요청 처리함 */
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

  const memberTotal = dashboard.comms.reduce((n, c) => n + c.ratios.total, 0);
  const upcoming = dashboard.alerts.filter((a) => a.level !== "OVERDUE").length;
  const overdue = dashboard.alerts.length - upcoming;
  const urgent = dashboard.alerts.filter((a) => a.level === "D7" || a.level === "OVERDUE").length;
  const kpis: { label: string; value: number; hint: string; tone?: "warn" | "danger" }[] = [
    { label: "내 담당 위원회", value: dashboard.comms.length, hint: "활성 위원회" },
    { label: "재임 중 위원", value: memberTotal, hint: "내 담당 위원회 합계" },
    {
      label: "임기만료 60일 이내",
      value: upcoming,
      hint: overdue ? `만료일 지남 ${overdue}명 별도` : `7일 이내 ${urgent}명`,
      tone: overdue ? "danger" : urgent ? "warn" : undefined,
    },
    { label: "처리할 열람 요청", value: inbox.length, hint: "승인·거절 대기", tone: inbox.length ? "warn" : undefined },
  ];

  return (
    <section className="flex flex-col gap-6">
      <PageHeader
        title={`안녕하세요, ${user.name}님`}
        description={
          isAdmin(user)
            ? "총괄담당자 계정입니다. 모든 위원회를 관리할 수 있습니다."
            : "부서 담당자 계정입니다. 본인이 담당자로 지정된 위원회를 관리할 수 있습니다."
        }
      />

      <dl className="grid grid-cols-2 overflow-hidden rounded-lg border border-border bg-card sm:grid-cols-4">
        {kpis.map((k, i) => (
          <div
            key={k.label}
            className={cn(
              "flex flex-col gap-1 px-5 py-4",
              i > 0 && "border-l border-border",
              i >= 2 && "max-sm:border-t",
              i === 2 && "max-sm:border-l-0",
            )}
          >
            <dt className="text-[13px] text-muted-foreground">{k.label}</dt>
            <dd
              className={cn(
                "text-[28px] leading-8 font-semibold tracking-[-0.02em] text-brand tabular-nums",
                k.tone === "warn" && "text-warning",
                k.tone === "danger" && "text-destructive",
              )}
            >
              {k.value}
            </dd>
            <dd className="text-xs text-muted-foreground">{k.hint}</dd>
          </div>
        ))}
      </dl>

      {/* 총괄: 승인을 기다리는 위원회 등록 (승인은 위원회 상세 화면에서) */}
      {pendingComms.length > 0 && (
        <Panel
          id="comm-approvals"
          title={`위원회 등록 승인 요청 ${pendingComms.length}건`}
          description="부서 담당자가 등록한 위원회입니다. 승인해야 통계·중복위촉 등 집계에 포함됩니다."
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border">
            {pendingComms.map((c) => (
              <li key={c.comm_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                <span className="flex min-w-0 flex-1 items-center gap-2">
                  <ClipboardCheck className="size-4 shrink-0 text-brand" aria-hidden />
                  <span className="truncate font-medium">{c.comm_name}</span>
                </span>
                <span className="text-[13px] text-muted-foreground">
                  {c.dept.dept_name} · 담당 {c.mng_user.user_name} · {kstDate(c.created_at)} 등록
                </span>
                <span className="flex items-center gap-1.5">
                  <Link href={`/committees/${c.comm_id}`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
                    내용 보기
                  </Link>
                  <ApprovalButtons
                    target={{ id: c.comm_id, name: c.comm_name, deptLabel: c.dept.dept_name, mngName: c.mng_user.user_name }}
                  />
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {/* 담당자: 반려된 내 위원회 등록 (고쳐서 다시 요청하거나 삭제) */}
      {rejectedComms.length > 0 && (
        <Panel
          id="comm-rejections"
          title={`반려된 위원회 등록 ${rejectedComms.length}건`}
          description="사유대로 고친 뒤 위원회 화면에서 '승인 다시 요청'을 누르세요."
          bodyClassName="p-0"
        >
          <ul className="divide-y divide-border">
            {rejectedComms.map((c) => (
              <li key={c.comm_id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3">
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-2 font-medium">
                    <Undo2 className="size-4 shrink-0 text-destructive" aria-hidden />
                    {c.comm_name}
                  </span>
                  <span className="text-[13px] text-muted-foreground">
                    사유: {c.reject_reason} · {c.rejecter?.user_name ?? "총괄담당자"}
                    {c.rejected_at ? ` · ${kstDate(c.rejected_at)}` : ""}
                  </span>
                </span>
                <Link href={`/committees/${c.comm_id}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
                  고치러 가기
                </Link>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      <div className="grid gap-6 xl:grid-cols-5">
        <div className="xl:col-span-3">
          <ExpiryAlerts alerts={dashboard.alerts} />
        </div>
        <div className="xl:col-span-2">
          <HomeSummary data={dashboard} />
        </div>
      </div>
      <div id="access-inbox" className="scroll-mt-20">
        <AccessInbox inbox={inbox} mine={mine} />
      </div>
    </section>
  );
}
