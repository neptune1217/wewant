/**
 * 홈 ④ 내 담당 위원회 — 머리에 합계(위원회 수·재임 위원 수·올해 회의 수), 아래는 위원회마다 한 줄:
 * 정원 대비 현원 · 성별 · 공무원/민간 · 올해 회의 개최 실적. 본인이 담당자인 위원회만(총괄도 같음).
 */
import { TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { COLORS } from "@/lib/chart-colors";
import type { CommSummary, Dashboard } from "@/lib/dashboard";
import { formatCapacity, isUnderCapacity } from "@/lib/rules/comm-rules";
import { cn } from "@/lib/utils";

/** 색 견본 네모 */
function Swatch({ color }: { color: string }) {
  return <span className="inline-block size-2 rounded-[2px]" style={{ background: color }} aria-hidden />;
}

/** 두 값을 나눈 얇은 막대 + 아래에 "남 3 · 여 1" */
function Split({
  label,
  a,
  b,
}: {
  label: string;
  a: { name: string; count: number; pct: number; color: string };
  b: { name: string; count: number; pct: number; color: string };
}) {
  const empty = a.count + b.count === 0;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div
        className="flex h-1.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={empty ? `${label}: 위원 없음` : `${label}: ${a.name} ${a.count}명, ${b.name} ${b.count}명`}
      >
        {!empty && (
          <>
            <div style={{ width: `${a.pct}%`, background: a.color }} />
            <div style={{ width: `${b.pct}%`, background: b.color }} />
          </>
        )}
      </div>
      <span className="flex items-center gap-1 text-xs text-muted-foreground tabular-nums">
        {empty ? (
          "-"
        ) : (
          <>
            <Swatch color={a.color} /> {a.name} {a.count}
            <span className="mx-0.5">·</span>
            <Swatch color={b.color} /> {b.name} {b.count}
          </>
        )}
      </span>
    </div>
  );
}

/** 정원 대비 현원 (최대 정원 초과 빨강, 범위 정원 최소 미달 주황) */
function Capacity({ c }: { c: CommSummary }) {
  const current = c.ratios.total;
  const pct = c.memberCap === 0 ? 0 : Math.min(100, Math.round((current / c.memberCap) * 100));
  const over = current > c.memberCap;
  const under = isUnderCapacity(current, c.memberCapMin);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="h-1.5 overflow-hidden rounded-full bg-muted" role="img" aria-label={`현원 ${current}명, 정원 ${formatCapacity(c.memberCapMin, c.memberCap)}`}>
        <div className={cn("h-full", over ? "bg-destructive" : under ? "bg-warning" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
      <span className={cn("text-xs tabular-nums text-muted-foreground", over && "font-medium text-destructive", under && "font-medium text-warning")}>
        {current} / {formatCapacity(c.memberCapMin, c.memberCap)}
        {over ? " 초과" : under ? " 미달" : ""}
      </span>
    </div>
  );
}

/** 올해 회의 실적 — 0회면 주황 경고 */
function Meetings({ c }: { c: CommSummary }) {
  if (c.meetingCount === 0) {
    return (
      <span className="inline-flex items-center gap-1 text-sm font-medium text-warning">
        <TriangleAlert className="size-3.5" aria-hidden /> 0회
      </span>
    );
  }
  return (
    <span className="flex flex-col">
      <span className="text-sm font-medium tabular-nums">{c.meetingCount}회</span>
      {c.lastMeetingDate && <span className="text-xs text-muted-foreground tabular-nums">최근 {c.lastMeetingDate.slice(5)}</span>}
    </span>
  );
}

/** 넓은 화면은 표처럼 칸을 맞추고, 좁은 화면은 칸 이름을 붙여 쌓는다 */
const COLS = "lg:grid lg:grid-cols-[minmax(11rem,1.3fr)_minmax(8rem,1fr)_minmax(8rem,1fr)_minmax(9rem,1fr)_6rem] lg:items-center lg:gap-x-6";

function Cell({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="text-[11px] text-muted-foreground lg:hidden">{label}</span>
      {children}
    </div>
  );
}

export function HomeSummary({ data, year }: { data: Dashboard; year: number }) {
  const comms = data.comms;
  const members = comms.reduce((n, c) => n + c.ratios.total, 0);
  const meetings = comms.reduce((n, c) => n + c.meetingCount, 0);
  const noMeeting = comms.filter((c) => c.meetingCount === 0).length;

  return (
    <section className="overflow-hidden rounded-lg border border-border bg-card" aria-labelledby="mine-title">
      <header className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-border px-5 py-3.5">
        <h2 id="mine-title" className="text-section-title">
          내 담당 위원회
        </h2>
        <dl className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-sm">
          <div className="flex items-baseline gap-1.5">
            <dt className="text-muted-foreground">위원회</dt>
            <dd className="text-lg font-semibold text-brand tabular-nums">{comms.length}개</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-muted-foreground">재임 위원</dt>
            <dd className="text-lg font-semibold text-brand tabular-nums">{members}명</dd>
          </div>
          <div className="flex items-baseline gap-1.5">
            <dt className="text-muted-foreground">{year}년 회의</dt>
            <dd className="text-lg font-semibold text-brand tabular-nums">{meetings}회</dd>
          </div>
          {noMeeting > 0 && (
            <div className="flex items-baseline gap-1.5 text-warning">
              <dt>회의 없음</dt>
              <dd className="font-semibold tabular-nums">{noMeeting}개</dd>
            </div>
          )}
        </dl>
      </header>

      {comms.length === 0 ? (
        <p className="px-5 py-4 text-sm text-muted-foreground">담당 중인 활성 위원회가 없습니다.</p>
      ) : (
        <>
          {/* 넓은 화면 칸 머리 */}
          <div className={cn("hidden border-b border-border bg-muted/40 px-5 py-2 text-xs font-medium text-muted-foreground", COLS)}>
            <span>위원회</span>
            <span>정원 대비 현원</span>
            <span>성별</span>
            <span>공무원 / 민간</span>
            <span>{year}년 회의</span>
          </div>
          <ul className="divide-y divide-border">
            {comms.map((c) => {
              const r = c.ratios;
              return (
                <li key={c.commId} className={cn("grid grid-cols-2 gap-x-4 gap-y-3 px-5 py-3 sm:grid-cols-4", COLS)}>
                  <div className="col-span-2 flex min-w-0 items-center gap-2 sm:col-span-4 lg:col-span-1">
                    <Link href={`/committees/${c.commId}`} className="truncate font-medium underline-offset-4 hover:underline">
                      {c.commName}
                    </Link>
                    {!c.approved && <Badge variant="outline">승인 대기</Badge>}
                  </div>
                  <Cell label="정원 대비 현원">
                    <Capacity c={c} />
                  </Cell>
                  <Cell label="성별">
                    <Split
                      label="성별"
                      a={{ name: "남", count: r.male, pct: r.malePct, color: COLORS.male }}
                      b={{ name: "여", count: r.female, pct: r.femalePct, color: COLORS.female }}
                    />
                  </Cell>
                  <Cell label="공무원 / 민간">
                    <Split
                      label="구분"
                      a={{ name: "공무원", count: r.public, pct: r.publicPct, color: COLORS.public }}
                      b={{ name: "민간", count: r.private, pct: r.privatePct, color: COLORS.private }}
                    />
                  </Cell>
                  <Cell label={`${year}년 회의`}>
                    <Meetings c={c} />
                  </Cell>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </section>
  );
}
