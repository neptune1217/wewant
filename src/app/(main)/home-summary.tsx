/** 홈 — 내 담당 위원회 구성 요약 (정원 대비 현원, 성별, 공무원/민간) */
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { COLORS } from "@/lib/chart-colors";
import type { CommSummary, Dashboard } from "@/lib/dashboard";
import { formatCapacity, isUnderCapacity } from "@/lib/rules/comm-rules";
import { cn } from "@/lib/utils";

type Part = { name: string; count: number; pct: number; color: string };

/** 색 견본 네모 */
function Swatch({ color }: { color: string }) {
  return <span className="mr-1 inline-block size-2.5 rounded-sm align-middle" style={{ background: color }} aria-hidden />;
}

/** 두 값을 나눈 가로 막대 (항목별 색) */
function SplitBar({ label, left, right }: { label: string; left: Part; right: Part }) {
  const empty = left.count + right.count === 0;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>
          {label} — <Swatch color={left.color} />
          {left.name} {left.count}명 ({left.pct}%)
        </span>
        <span>
          <Swatch color={right.color} />
          {right.name} {right.count}명 ({right.pct}%)
        </span>
      </div>
      <div
        className="flex h-2.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={empty ? `${label}: 위원 없음` : `${label}: ${left.name} ${left.pct}%, ${right.name} ${right.pct}%`}
      >
        {!empty && (
          <>
            <div style={{ width: `${left.pct}%`, background: left.color }} />
            <div style={{ width: `${right.pct}%`, background: right.color }} />
          </>
        )}
      </div>
    </div>
  );
}

/** 정원 대비 현원 막대 (최대 정원을 넘으면 빨강, 범위 정원의 최소에 못 미치면 주황 글자) */
function CapacityBar({ current, cap, capMin }: { current: number; cap: number; capMin: number | null }) {
  const pct = cap === 0 ? 0 : Math.min(100, Math.round((current / cap) * 100));
  const over = current > cap;
  const under = isUnderCapacity(current, capMin);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex justify-between text-xs text-muted-foreground">
        <span>정원 대비 현원</span>
        <span className={cn(over && "font-medium text-destructive", under && "font-medium text-warning")}>
          {current} / {formatCapacity(capMin, cap)}
          {over ? " (정원 초과)" : under ? " (정원 미달)" : ""}
        </span>
      </div>
      <div
        className="h-2.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`현원 ${current}명, 정원 ${formatCapacity(capMin, cap)}`}
      >
        <div className={cn("h-full", over ? "bg-destructive" : "bg-primary")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function CommCard({ c }: { c: CommSummary }) {
  const r = c.ratios;
  return (
    <li className="flex flex-col gap-2 rounded-lg border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <Link href={`/committees/${c.commId}`} className="font-medium underline-offset-4 hover:underline">
          {c.commName}
        </Link>
        {!c.approved && <Badge variant="outline">승인 대기</Badge>}
      </div>
      <div className="flex flex-col gap-2.5">
        <CapacityBar current={r.total} cap={c.memberCap} capMin={c.memberCapMin} />
        <SplitBar
          label="성별"
          left={{ name: "남", count: r.male, pct: r.malePct, color: COLORS.male }}
          right={{ name: "여", count: r.female, pct: r.femalePct, color: COLORS.female }}
        />
        <SplitBar
          label="구분"
          left={{ name: "공무원", count: r.public, pct: r.publicPct, color: COLORS.public }}
          right={{ name: "민간", count: r.private, pct: r.privatePct, color: COLORS.private }}
        />
      </div>
    </li>
  );
}

export function HomeSummary({ data }: { data: Dashboard }) {
  return (
    <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-section-title">내 담당 위원회 요약</h2>
        <span className="text-xs text-muted-foreground">재임 중 위원 기준</span>
      </div>
      {data.comms.length === 0 ? (
        <p className="text-sm text-muted-foreground">담당 중인 활성 위원회가 없습니다.</p>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-1">
          {data.comms.map((c) => (
            <CommCard key={c.commId} c={c} />
          ))}
        </ul>
      )}
    </section>
  );
}
