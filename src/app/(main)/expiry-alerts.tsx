"use client";

/**
 * 홈 ② 임기만료 예정 (재임 중 위촉직, 만료 60일 이내 + 만료일 지남).
 * 머리에 구간별 인원(지남·7일·30일·60일, 겹치지 않음)을 한 줄로 두고, 누르면 그 구간만 걸러 본다.
 * 목록은 급한 순(지난 건 → D-day가 가까운 순).
 */
import Link from "next/link";
import { useState } from "react";
import type { ExpiryAlertRow } from "@/lib/dashboard";
import { ALERT_WINDOW_DAYS, expiryLevelCounts, type ExpiryLevel } from "@/lib/rules/dashboard-rules";
import { cn } from "@/lib/utils";

const LEVELS: { level: ExpiryLevel; label: string }[] = [
  { level: "OVERDUE", label: "만료일 지남" },
  { level: "D7", label: "7일 이내" },
  { level: "D30", label: "8~30일" },
  { level: "D60", label: "31~60일" },
];

/** 구간 칸 색 (급할수록 진하게) — 0명이면 흐리게 */
const LEVEL_TILE: Record<ExpiryLevel, string> = {
  OVERDUE: "border-destructive/30 bg-danger-soft text-destructive",
  D7: "border-destructive/20 bg-danger-soft/60 text-destructive",
  D30: "border-warning/25 bg-warning-soft text-warning",
  D60: "border-border bg-muted/50 text-foreground",
};

const LEVEL_BADGE: Record<ExpiryLevel, string> = {
  OVERDUE: "bg-destructive text-white",
  D7: "bg-destructive/15 text-destructive",
  D30: "bg-warning-soft text-warning",
  D60: "bg-muted text-muted-foreground",
};

const ddayText = (d: number) => (d < 0 ? `D+${-d}` : d === 0 ? "D-day" : `D-${d}`);

export function ExpiryAlerts({ alerts }: { alerts: ExpiryAlertRow[] }) {
  const counts = expiryLevelCounts(alerts);
  const [only, setOnly] = useState<ExpiryLevel | null>(null);
  const rows = only ? alerts.filter((a) => a.level === only) : alerts;

  return (
    <section className="flex h-full flex-col gap-3 rounded-lg border border-border bg-card p-5" aria-labelledby="expiry-title">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 id="expiry-title" className="text-section-title">
          임기만료 예정 <span className="tabular-nums">{alerts.length}</span>명
        </h2>
        <span className="text-xs text-muted-foreground">재임 중 위촉직 · {ALERT_WINDOW_DAYS}일 이내와 만료일 지남</span>
      </div>

      {/* 구간별 인원 — 누르면 그 구간만 (다시 누르면 전체) */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="group" aria-label="임기만료 구간">
        {LEVELS.map(({ level, label }) => {
          const n = counts[level];
          const on = only === level;
          return (
            <button
              key={level}
              type="button"
              aria-pressed={on}
              disabled={n === 0}
              onClick={() => setOnly(on ? null : level)}
              className={cn(
                "flex flex-col items-start rounded-md border px-3 py-2 text-left transition-[box-shadow,opacity]",
                LEVEL_TILE[level],
                n === 0 && "cursor-default opacity-45",
                on && "ring-2 ring-brand-accent/50",
              )}
            >
              <span className="text-xs font-medium">{label}</span>
              <span className="text-xl leading-7 font-semibold tabular-nums" data-expiry-level={level}>
                {n}
                <span className="ml-0.5 text-xs font-medium">명</span>
              </span>
            </button>
          );
        })}
      </div>

      {alerts.length === 0 ? (
        <p className="text-sm text-muted-foreground">{ALERT_WINDOW_DAYS}일 이내에 임기가 끝나는 위원이 없습니다.</p>
      ) : (
        <>
          {only && (
            <p className="text-xs text-muted-foreground">
              {LEVELS.find((l) => l.level === only)?.label}만 보는 중 ·{" "}
              <button type="button" className="underline underline-offset-2 hover:text-foreground" onClick={() => setOnly(null)}>
                전체 보기
              </button>
            </p>
          )}
          <ul className="-my-1 max-h-80 divide-y overflow-y-auto text-sm">
            {rows.map((a) => (
              <li key={a.appointId} className="flex items-center justify-between gap-2 py-2" data-dday={a.dday}>
                <span className="min-w-0">
                  <span className="font-medium">{a.name}</span>
                  <span className="text-muted-foreground"> · {a.apposName} · </span>
                  <Link href={`/committees/${a.commId}`} className="underline-offset-4 hover:underline">
                    {a.commName}
                  </Link>
                </span>
                <span className="flex shrink-0 items-center gap-2 whitespace-nowrap">
                  <span className="text-xs text-muted-foreground tabular-nums">{a.expireDue}</span>
                  <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold tabular-nums", LEVEL_BADGE[a.level])}>
                    {ddayText(a.dday)}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
