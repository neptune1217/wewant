import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { requireUser, todayKST } from "@/lib/permissions";
import { DUP_WARN_THRESHOLD } from "@/lib/rules/duplicate-rules";
import { parseStatsDept } from "@/lib/rules/stats-rules";
import { loadMeetingAndDupStats, loadStats, loadStatsDepts } from "@/lib/stats";
import { cn } from "@/lib/utils";
import { MeetingPerformance } from "./meeting-performance";
import { StatsCharts, UnitChart } from "./stats-charts";

export const metadata: Metadata = { title: "통계 | 춘천시 위원회·위원 통합관리" };

/**
 * 통계 — 범위(전체/국소/부서)별 위원회 수, 위원 수, 중복위촉 인원, 회의 개최 실적, 성별·구분·위촉유형·연령대 분포.
 * 집계 대상(활성+승인) 위원회의 재임 중 위원만 센다. 총괄·부서 계정 모두 같은 숫자를 본다(개인 정보 없음).
 */
export default async function StatsPage({ searchParams }: PageProps<"/stats">) {
  await requireUser();
  const { depts, options, names } = await loadStatsDepts();
  const deptId = parseStatsDept(await searchParams, depts);
  const [stats, extra] = await Promise.all([loadStats(depts, deptId, names), loadMeetingAndDupStats(depts, deptId)]);
  const unitKind = deptId ? "부서별" : "국소별";
  const scopeLabel = deptId ? options.find((o) => o.value === deptId)?.label : "춘천시 전체";

  const cards: { label: string; value: number; hint: string; warn?: boolean }[] = [
    { label: "위원회", value: stats.commCount, hint: "운영 중(승인된 활성) 위원회" },
    { label: "위원", value: stats.memberCount, hint: "재임 중 위촉 건 (한 사람이 두 위원회면 2명)" },
    { label: "실인원", value: stats.personCount, hint: "같은 사람은 1명으로" },
    {
      label: "중복위촉 인원",
      value: extra.multiAppointedCount,
      hint: `위촉직 ${DUP_WARN_THRESHOLD}개 이상 재임 중 (조례상 3개까지)`,
      warn: extra.multiAppointedCount > 0,
    },
  ];

  return (
    <section className="flex flex-col gap-5">
      <PageHeader title="통계" description="승인된 활성 위원회의 재임 중 위원 기준입니다. 분포는 위원(위촉 건) 기준입니다." />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-5">
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="stats-dept">범위</Label>
          <select
            id="stats-dept"
            name="dept"
            defaultValue={deptId ?? ""}
            className="h-9 w-72 max-w-full rounded-md border border-input bg-card px-2.5 text-sm shadow-xs outline-none transition-[border-color,box-shadow] hover:border-brand-accent/60 focus-visible:border-brand-accent focus-visible:ring-3 focus-visible:ring-brand-accent/20"
          >
            <option value="">춘천시 전체</option>
            {(["국소", "부서"] as const).map((g) => (
              <optgroup key={g} label={g === "국소" ? "국소 (하위 부서 포함)" : "부서"}>
                {options
                  .filter((o) => o.group === g)
                  .map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
            ))}
          </select>
        </div>
        <Button type="submit">보기</Button>
      </form>

      <h2 className="text-lg font-semibold" data-testid="stats-scope">
        {scopeLabel}
      </h2>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map(({ label, value, hint, warn }) => (
          <div key={label} className="rounded-lg border border-border bg-card p-5">
            <p className="text-sm text-muted-foreground">{label}</p>
            <p
              className={cn(
                "text-[28px] leading-9 font-semibold tracking-[-0.02em] text-brand tabular-nums",
                warn && "text-destructive",
              )}
              data-stat-card={label}
            >
              {value}
              {label === "중복위촉 인원" && <span className="ml-1 text-base font-medium">명</span>}
            </p>
            <p className="text-xs text-muted-foreground">{hint}</p>
          </div>
        ))}
      </div>
      <MeetingPerformance comms={extra.meetingComms} thisYear={todayKST().getUTCFullYear()} />
      {stats.units && <UnitChart unitKind={unitKind} unitLabel={unitKind === "국소별" ? "국소" : "부서"} data={stats.units} />}
      <StatsCharts stats={stats} />
    </section>
  );
}
