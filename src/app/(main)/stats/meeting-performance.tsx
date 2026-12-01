"use client";

/**
 * 연도별 회의 개최 실적 점검 — "○○년에 회의를 N회 이하로 연 위원회"를 연도·횟수를 바꾸는 즉시 다시 센다.
 * 범위(전체/국소/부서) 안의 운영 중(승인된 활성) 위원회가 대상. 계산은 rules/stats-rules.ts의 lowMeetingComms.
 */
import { useId, useState } from "react";
import Link from "next/link";
import { Input } from "@/components/ui/input";
import { lowMeetingComms, meetingYears } from "@/lib/rules/stats-rules";
import type { MeetingCommRow } from "@/lib/stats";

const SELECT =
  "h-9 rounded-md border border-input bg-card px-2.5 text-sm shadow-xs outline-none transition-[border-color,box-shadow] hover:border-brand-accent/60 focus-visible:border-brand-accent focus-visible:ring-3 focus-visible:ring-brand-accent/20";

export function MeetingPerformance({ comms, thisYear }: { comms: MeetingCommRow[]; thisYear: number }) {
  const id = useId();
  const years = meetingYears(comms, thisYear);
  const [year, setYear] = useState(thisYear);
  const [maxText, setMaxText] = useState("1");
  const max = maxText.trim() === "" ? 0 : Number(maxText);
  const low = lowMeetingComms(comms, year, max);
  const shownMax = Math.max(0, Math.floor(Number.isFinite(max) ? max : 0));

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5" aria-labelledby={`${id}-title`}>
      <div className="flex flex-col gap-1">
        <h3 id={`${id}-title`} className="font-medium">
          회의 개최 실적 점검
        </h3>
        <p className="text-xs text-muted-foreground">연도와 횟수를 바꾸면 바로 다시 셉니다. 회의내역에 등록된 회의 기준입니다.</p>
      </div>

      {/* 문장처럼 읽히는 조건: [2026]년에 회의를 [1]회 이하로 연 위원회 */}
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <label htmlFor={`${id}-year`} className="sr-only">
          연도
        </label>
        <select id={`${id}-year`} value={year} onChange={(e) => setYear(Number(e.target.value))} className={SELECT}>
          {years.map((y) => (
            <option key={y} value={y}>
              {y}
            </option>
          ))}
        </select>
        <span>년에 회의를</span>
        <label htmlFor={`${id}-max`} className="sr-only">
          회의 개최 횟수
        </label>
        <Input
          id={`${id}-max`}
          type="number"
          inputMode="numeric"
          min={0}
          step={1}
          value={maxText}
          onChange={(e) => setMaxText(e.target.value)}
          className="w-20 text-right tabular-nums"
        />
        <span>회 이하로 연 위원회</span>
      </div>

      <div className="flex items-baseline gap-2" aria-live="polite">
        <span
          className="text-[28px] leading-9 font-semibold tracking-[-0.02em] text-brand tabular-nums"
          data-testid="low-meeting-count"
        >
          {low.length}
        </span>
        <span className="text-sm text-muted-foreground">
          개 / 운영 중 위원회 {comms.length}개 ({year}년 {shownMax}회 이하)
        </span>
      </div>

      {low.length > 0 && (
        <ul className="flex flex-wrap gap-1.5">
          {low.map((c) => (
            <li key={c.commId}>
              <Link
                href={`/committees/${c.commId}`}
                className="inline-flex items-center gap-1.5 rounded-full border border-border bg-muted/40 px-2.5 py-1 text-xs transition-colors hover:border-brand-soft hover:bg-selected hover:text-brand"
              >
                {c.name}
                <span className={c.count === 0 ? "font-semibold text-destructive" : "text-muted-foreground"}>{c.count}회</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
