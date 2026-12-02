"use client";

/**
 * 홈 ① 처리할 일 — 내가 처리해야 하는 일을 한 상자에 탭으로 모은다(건수가 있는 것만 탭으로).
 * - 위원회 등록 승인 요청 (총괄)        #comm-approvals
 * - 처리할 열람 요청 (담당자·총괄)      #access-inbox
 * - 반려된 내 위원회 등록 (담당자)      #comm-rejections
 * 아무것도 없으면 한 줄로 접는다. 알림에서 주소 끝(#access-inbox 등)으로 들어오면 그 탭을 연다.
 */
import { CircleCheck, ClipboardCheck, Eye, Undo2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { FieldError, FormDialog } from "@/components/form/form-dialog";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DEFAULT_VIEW_DAYS, MAX_VIEW_DAYS, MIN_VIEW_DAYS } from "@/lib/rules/access-rules";
import { cn } from "@/lib/utils";
import { decideAccess } from "./committees/[commId]/access-actions";
import { ApprovalButtons } from "./committees/approval-dialogs";

export type ApprovalRow = { commId: string; commName: string; deptName: string; mngName: string; createdAt: string };
export type InboxRow = { reqId: string; commId: string; commName: string; requester: string; reason: string; reqAt: string };
export type RejectedRow = { commId: string; commName: string; reason: string; rejecter: string; rejectedAt: string };

type GroupKey = "comm-approvals" | "access-inbox" | "comm-rejections";
type Group = { key: GroupKey; label: string; icon: LucideIcon; count: number };

export function TodoPanel({
  approvals,
  inbox,
  rejected,
}: {
  approvals: ApprovalRow[];
  inbox: InboxRow[];
  rejected: RejectedRow[];
}) {
  const groups: Group[] = (
    [
      { key: "comm-approvals", label: "위원회 승인 요청", icon: ClipboardCheck, count: approvals.length },
      { key: "access-inbox", label: "열람 요청", icon: Eye, count: inbox.length },
      { key: "comm-rejections", label: "반려된 내 등록", icon: Undo2, count: rejected.length },
    ] satisfies Group[]
  ).filter((g) => g.count > 0);
  const total = groups.reduce((n, g) => n + g.count, 0);

  const [picked, setPicked] = useState<GroupKey | null>(null);
  // 고른 탭이 다 처리되어 사라지면 남은 첫 탭으로
  const active = groups.find((g) => g.key === picked)?.key ?? groups[0]?.key ?? null;

  // 알림에서 /#access-inbox 처럼 들어오면 그 탭을 열고 상자로 스크롤
  useEffect(() => {
    const key = window.location.hash.slice(1) as GroupKey;
    if (!["comm-approvals", "access-inbox", "comm-rejections"].includes(key)) return;
    const t = window.setTimeout(() => {
      setPicked(key);
      document.getElementById("todo")?.scrollIntoView({ block: "start" });
    }, 0);
    return () => window.clearTimeout(t);
  }, []);

  if (total === 0) {
    return (
      <section id="todo" className="flex items-center gap-2 rounded-lg border border-border bg-card px-5 py-3 text-sm">
        <CircleCheck className="size-4 text-success" aria-hidden />
        <span className="font-medium">처리할 일이 없습니다</span>
        <span className="text-muted-foreground">— 승인 요청·열람 요청·반려된 등록이 생기면 여기에 모입니다.</span>
      </section>
    );
  }

  return (
    <section id="todo" className="scroll-mt-20 overflow-hidden rounded-lg border border-border bg-card" aria-labelledby="todo-title">
      <header className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 pt-3.5">
        <h2 id="todo-title" className="text-section-title pb-3">
          처리할 일 <span className="text-brand tabular-nums">{total}</span>건
        </h2>
        <div role="tablist" aria-label="처리할 일 종류" className="flex flex-wrap gap-1">
          {groups.map((g) => {
            const on = g.key === active;
            return (
              <button
                key={g.key}
                type="button"
                role="tab"
                aria-selected={on}
                aria-controls={g.key}
                onClick={() => setPicked(g.key)}
                className={cn(
                  "-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 pt-1 pb-2.5 text-sm transition-colors",
                  on
                    ? "border-brand font-semibold text-brand"
                    : "border-transparent text-muted-foreground hover:text-foreground",
                )}
              >
                <g.icon className="size-4" aria-hidden />
                {g.label}
                <span
                  className={cn(
                    "grid min-w-5 place-items-center rounded-full px-1.5 text-xs font-semibold tabular-nums",
                    on ? "bg-brand text-white" : "bg-muted text-muted-foreground",
                  )}
                >
                  {g.count}
                </span>
              </button>
            );
          })}
        </div>
      </header>

      <div role="tabpanel" id={active ?? undefined} aria-label={groups.find((g) => g.key === active)?.label}>
        {active === "comm-approvals" && <ApprovalList rows={approvals} />}
        {active === "access-inbox" && <InboxList rows={inbox} />}
        {active === "comm-rejections" && <RejectedList rows={rejected} />}
      </div>
    </section>
  );
}

const ROW = "flex flex-wrap items-center gap-x-4 gap-y-1.5 px-5 py-3";

function ApprovalList({ rows }: { rows: ApprovalRow[] }) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((c) => (
        <li key={c.commId} className={ROW}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="truncate font-medium">{c.commName}</span>
            <span className="text-[13px] text-muted-foreground">
              {c.deptName} · 담당 {c.mngName} · {c.createdAt} 등록
            </span>
          </span>
          <span className="flex items-center gap-1.5">
            <Link href={`/committees/${c.commId}`} className={buttonVariants({ size: "sm", variant: "ghost" })}>
              내용 보기
            </Link>
            <ApprovalButtons target={{ id: c.commId, name: c.commName, deptLabel: c.deptName, mngName: c.mngName }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

type Deciding = { row: InboxRow; decision: "APPROVE" | "REJECT" } | null;

function InboxList({ rows }: { rows: InboxRow[] }) {
  const [deciding, setDeciding] = useState<Deciding>(null);
  return (
    <>
      <ul className="divide-y divide-border">
        {rows.map((r) => (
          <li key={r.reqId} className={ROW}>
            <span className="flex min-w-0 flex-1 flex-col">
              <span>
                <Link href={`/committees/${r.commId}`} className="font-medium underline-offset-4 hover:underline">
                  {r.commName}
                </Link>
                <span className="text-[13px] text-muted-foreground"> · {r.requester} · {r.reqAt}</span>
              </span>
              <span className="text-[13px] break-words text-muted-foreground">사유: {r.reason}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <Button size="sm" onClick={() => setDeciding({ row: r, decision: "APPROVE" })}>
                승인
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDeciding({ row: r, decision: "REJECT" })}>
                거절
              </Button>
            </span>
          </li>
        ))}
      </ul>

      {deciding && (
        <FormDialog
          open
          onOpenChange={(o) => !o && setDeciding(null)}
          title={`열람 ${deciding.decision === "APPROVE" ? "승인" : "거절"} — ${deciding.row.commName}`}
          description={`요청자: ${deciding.row.requester} / 사유: ${deciding.row.reason}`}
          action={decideAccess}
          submitLabel={deciding.decision === "APPROVE" ? "승인" : "거절"}
        >
          <input type="hidden" name="req_id" value={deciding.row.reqId} />
          <input type="hidden" name="decision" value={deciding.decision} />
          {deciding.decision === "APPROVE" ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="view_days">열람 기간 (일)</Label>
              <Input
                id="view_days"
                name="view_days"
                type="number"
                min={MIN_VIEW_DAYS}
                max={MAX_VIEW_DAYS}
                defaultValue={DEFAULT_VIEW_DAYS}
                required
                className="w-32"
              />
              <p className="text-xs text-muted-foreground">
                오늘부터 {MIN_VIEW_DAYS}~{MAX_VIEW_DAYS}일. 기간 동안 읽기 전용으로 열람하며, 끝나면 다시 요청해야 합니다.
              </p>
              <FieldError name="view_days" />
            </div>
          ) : (
            <p className="text-sm">이 열람 요청을 거절합니다. 요청자는 필요하면 다시 요청할 수 있습니다.</p>
          )}
        </FormDialog>
      )}
    </>
  );
}

function RejectedList({ rows }: { rows: RejectedRow[] }) {
  return (
    <ul className="divide-y divide-border">
      {rows.map((c) => (
        <li key={c.commId} className={ROW}>
          <span className="flex min-w-0 flex-1 flex-col">
            <span className="font-medium">{c.commName}</span>
            <span className="text-[13px] text-muted-foreground">
              사유: {c.reason} · {c.rejecter} · {c.rejectedAt}
            </span>
          </span>
          <Link href={`/committees/${c.commId}`} className={buttonVariants({ size: "sm", variant: "outline" })}>
            고쳐서 다시 요청
          </Link>
        </li>
      ))}
    </ul>
  );
}
