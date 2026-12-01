"use client";

/**
 * 통계 차트 (Recharts).
 * - 성별·구분·위촉유형: 차트 아래에 같은 숫자의 표
 * - 연령대·단위별 막대: 막대 위에 숫자를 쓰고, 표는 화면 읽기 프로그램용으로만 둔다(화면에는 안 보임)
 */
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  LabelList,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { COLORS } from "@/lib/chart-colors";
import type { Bucket, StatsResult } from "@/lib/rules/stats-rules";
import type { UnitStat } from "@/lib/stats";

/** 두 범주 차트의 색 — 성별·구분은 홈 요약과 같은 색(src/lib/chart-colors.ts), 위촉유형은 파랑·노랑 */
const GENDER_COLORS = [COLORS.male, COLORS.female];
const PUBLIC_COLORS = [COLORS.public, COLORS.private];
const TYPE_COLORS = ["#2563eb", "#f59e0b"];
const BAR_COLOR = "#2563eb";

const pct = (n: number, total: number) => (total === 0 ? 0 : Math.round((n / total) * 100));

function NumbersTable({
  title,
  data,
  total,
  colors,
  srOnly = false,
}: {
  title: string;
  data: Bucket[];
  total: number;
  colors?: string[];
  /** 화면에는 숨기고 화면 읽기 프로그램에만 */
  srOnly?: boolean;
}) {
  return (
    <table className={srOnly ? "sr-only" : "w-full text-sm"} data-stat={title}>
      <caption className="sr-only">{title} 숫자</caption>
      <tbody>
        {data.map((b, i) => (
          <tr key={b.key} className="border-t first:border-t-0">
            <th scope="row" className="py-1 text-left font-normal">
              {colors && (
                <span className="mr-1.5 inline-block size-2.5 rounded-sm align-middle" style={{ background: colors[i] }} />
              )}
              {b.label}
            </th>
            <td className="py-1 text-right tabular-nums" data-key={b.key}>
              {b.count}명
            </td>
            <td className="w-14 py-1 text-right tabular-nums text-muted-foreground">{pct(b.count, total)}%</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function PairChart({ title, data, total, colors }: { title: string; data: Bucket[]; total: number; colors: string[] }) {
  return (
    <figure className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5">
      <figcaption className="font-medium">{title}</figcaption>
      <div className="h-44" aria-hidden>
        {total === 0 ? (
          <p className="flex h-full items-center justify-center text-sm text-muted-foreground">위원 없음</p>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie data={data} dataKey="count" nameKey="label" innerRadius="55%" outerRadius="90%" isAnimationActive={false}>
                {data.map((b, i) => (
                  <Cell key={b.key} fill={colors[i]} />
                ))}
              </Pie>
              <Tooltip formatter={(v) => [`${v}명`, ""]} />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
      <NumbersTable title={title} data={data} total={total} colors={colors} />
    </figure>
  );
}

export function StatsCharts({ stats }: { stats: StatsResult }) {
  const total = stats.memberCount;
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <PairChart title="성별" data={stats.gender} total={total} colors={GENDER_COLORS} />
      <PairChart title="구분(공무원·민간)" data={stats.publicType} total={total} colors={PUBLIC_COLORS} />
      <PairChart title="위촉유형" data={stats.appointType} total={total} colors={TYPE_COLORS} />
      <figure className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5 md:col-span-3">
        <figcaption className="font-medium">연령대 (오늘 기준 만 나이)</figcaption>
        <div className="h-56" aria-hidden>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.ageBands} margin={{ top: 20, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid vertical={false} strokeOpacity={0.3} />
              <XAxis dataKey="label" tick={{ fontSize: 12 }} />
              <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
              <Tooltip formatter={(v) => [`${v}명`, "위원"]} cursor={{ fillOpacity: 0.1 }} />
              <Bar dataKey="count" fill={BAR_COLOR} radius={[4, 4, 0, 0]} isAnimationActive={false}>
                <LabelList dataKey="count" position="top" fontSize={12} formatter={(v) => `${v}명`} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
        <NumbersTable title="연령대" data={stats.ageBands} total={total} srOnly />
      </figure>
    </div>
  );
}

/** 막대 하나에 필요한 가로 폭(px) — 단위가 많으면 그래프를 넓혀 가로로 스크롤 */
const UNIT_SLOT = 56;

/**
 * 단위별(국소별·부서별) 위원회 수와 위원 수.
 * 두 값의 크기 차이가 커서 위원회 수는 왼쪽 축, 위원 수는 오른쪽 축을 따로 쓴다.
 */
export function UnitChart({ title, unitLabel, data }: { title: string; unitLabel: string; data: UnitStat[] }) {
  return (
    <figure className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5">
      <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
        <span className="font-medium">{title}</span>
        <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            <span className="mr-1 inline-block size-2.5 rounded-sm align-middle" style={{ background: COLORS.comm }} />
            위원회 수(개) — 왼쪽 축
          </span>
          <span>
            <span className="mr-1 inline-block size-2.5 rounded-sm align-middle" style={{ background: COLORS.member }} />
            위원 수(명) — 오른쪽 축
          </span>
        </span>
      </figcaption>
      {data.length === 0 ? (
        <p className="py-10 text-center text-sm text-muted-foreground">하위 {unitLabel}가 없습니다.</p>
      ) : (
        <div className="overflow-x-auto" aria-hidden>
          <div className="h-80" style={{ minWidth: data.length * UNIT_SLOT }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data} margin={{ top: 20, right: 4, left: 4, bottom: 8 }} barGap={2}>
                <CartesianGrid vertical={false} strokeOpacity={0.3} />
                <XAxis dataKey="label" interval={0} tick={{ fontSize: 12 }} angle={-30} textAnchor="end" height={64} />
                <YAxis
                  yAxisId="comm"
                  orientation="left"
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: COLORS.comm }}
                  stroke={COLORS.comm}
                  width={36}
                />
                <YAxis
                  yAxisId="member"
                  orientation="right"
                  allowDecimals={false}
                  tick={{ fontSize: 12, fill: COLORS.member }}
                  stroke={COLORS.member}
                  width={40}
                />
                <Tooltip
                  formatter={(v, name) => (name === "위원회 수" ? [`${v}개`, name] : [`${v}명`, name])}
                  cursor={{ fillOpacity: 0.08 }}
                />
                <Bar
                  yAxisId="comm"
                  dataKey="commCount"
                  name="위원회 수"
                  fill={COLORS.comm}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={false}
                >
                  <LabelList dataKey="commCount" position="top" fontSize={11} fill={COLORS.comm} />
                </Bar>
                <Bar
                  yAxisId="member"
                  dataKey="memberCount"
                  name="위원 수"
                  fill={COLORS.member}
                  radius={[3, 3, 0, 0]}
                  maxBarSize={28}
                  isAnimationActive={false}
                >
                  <LabelList dataKey="memberCount" position="top" fontSize={11} fill={COLORS.member} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
      {/* 화면 읽기 프로그램용 숫자 표 */}
      <table className="sr-only" data-stat={title}>
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">{unitLabel}</th>
            <th scope="col">위원회 수</th>
            <th scope="col">위원 수</th>
          </tr>
        </thead>
        <tbody>
          {data.map((u) => (
            <tr key={u.unitId}>
              <th scope="row">{u.label}</th>
              <td>{u.commCount}개</td>
              <td>{u.memberCount}명</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
