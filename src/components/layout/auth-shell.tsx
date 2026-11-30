/** 로그인·비밀번호 변경 화면 틀 — 왼쪽 브랜드 영역(넓은 화면), 오른쪽 입력 카드 */
import { Landmark, ShieldCheck, Users } from "lucide-react";
import type { ReactNode } from "react";

const POINTS = [
  { icon: Landmark, text: "부서마다 따로 관리하던 위원회·위원 정보를 한곳에서" },
  { icon: Users, text: "임기만료·중복위촉을 놓치지 않도록 알림과 경고" },
  { icon: ShieldCheck, text: "담당자별 권한과 모든 변경 이력 기록" },
];

export function AuthShell({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <main className="grid min-h-screen flex-1 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand via-brand to-brand-navy p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div
          aria-hidden
          className="pointer-events-none absolute -top-32 -right-32 size-96 rounded-full bg-brand-accent/30 blur-3xl"
        />
        <div className="relative flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-white/15 font-bold ring-1 ring-white/20">W</span>
          <span className="flex flex-col leading-tight">
            <span className="text-base font-semibold">WeWant</span>
            <span className="text-xs text-sidebar-muted">춘천시 위원회·위원 통합관리</span>
          </span>
        </div>
        <div className="relative flex max-w-md flex-col gap-6">
          <p className="text-[28px] leading-snug font-semibold tracking-[-0.02em]">
            위원회 업무를
            <br />
            더 정확하고 간결하게
          </p>
          <ul className="flex flex-col gap-3">
            {POINTS.map((p) => (
              <li key={p.text} className="flex items-center gap-3 text-sm text-sidebar-foreground">
                <span className="grid size-8 shrink-0 place-items-center rounded-md bg-white/10 ring-1 ring-white/15">
                  <p.icon className="size-4" aria-hidden />
                </span>
                {p.text}
              </li>
            ))}
          </ul>
        </div>
        <p className="relative text-xs text-sidebar-muted">프로토타입 · 모든 데이터는 가상입니다</p>
      </aside>

      <div className="flex items-center justify-center bg-background px-4 py-16">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex items-center gap-2 lg:hidden">
            <span className="grid size-8 place-items-center rounded-lg bg-brand text-sm font-bold text-white">W</span>
            <span className="text-sm font-semibold">WeWant · 춘천시 위원회·위원 통합관리</span>
          </div>
          <div className="rounded-xl border border-border bg-card p-7 shadow-sm shadow-brand-navy/5">
            <h1 className="text-xl font-semibold tracking-[-0.01em]">{title}</h1>
            <p className="mt-1 mb-6 text-[13px] text-muted-foreground">{description}</p>
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
