/**
 * 로그인·비밀번호 변경 화면 틀 — 화면 전체에 회의 그림 배경,
 * 왼쪽 브랜드 영역(넓은 화면, 인디고 막을 덮어 글자가 읽히게), 오른쪽 입력 카드.
 * 그림은 소스에 넣어 빌드가 /_next/static으로 내보낸다(로그인 전에도 열리는 주소 — public/에 두면 proxy가 막는다).
 */
import { Landmark, ShieldCheck, Users } from "lucide-react";
import Image from "next/image";
import type { ReactNode } from "react";
import background from "@/assets/login-background.webp";

const POINTS = [
  { icon: Landmark, text: "부서마다 따로 관리하던 위원회·위원 정보를 한곳에서" },
  { icon: Users, text: "임기만료·중복위촉을 놓치지 않도록 알림과 경고" },
  { icon: ShieldCheck, text: "담당자별 권한과 모든 변경 이력 기록" },
];

export function AuthShell({ title, description, children }: { title: string; description: ReactNode; children: ReactNode }) {
  return (
    <main className="relative isolate grid min-h-screen flex-1 overflow-hidden lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      {/* 배경 그림 (꾸밈용이라 화면 읽기 프로그램에는 알리지 않음) */}
      <Image
        src={background}
        alt=""
        fill
        priority
        placeholder="blur"
        unoptimized // 이미 가벼운 WebP(약 170KB) — 서버에서 다시 변환하지 않는다
        sizes="100vw"
        className="-z-10 object-cover object-center"
      />
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand/92 via-brand/85 to-brand-navy/90 p-12 text-white backdrop-blur-[1px] lg:flex lg:flex-col lg:justify-between">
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

      {/* 입력 쪽은 그림이 은은하게 비치도록 옅은 막 + 살짝 흐리게, 카드는 불투명 */}
      <div className="flex items-center justify-center bg-background/70 px-4 py-16 backdrop-blur-[2px]">
        <div className="w-full max-w-sm">
          <div className="mb-6 flex w-fit items-center gap-2 rounded-lg bg-card/90 px-3 py-2 shadow-sm lg:hidden">
            <span className="grid size-8 place-items-center rounded-lg bg-brand text-sm font-bold text-white">W</span>
            <span className="text-sm font-semibold">WeWant · 춘천시 위원회·위원 통합관리</span>
          </div>
          <div className="rounded-xl border border-border bg-card p-7 shadow-xl shadow-brand-navy/15">
            <h1 className="text-xl font-semibold tracking-[-0.01em]">{title}</h1>
            <p className="mt-1 mb-6 text-[13px] text-muted-foreground">{description}</p>
            {children}
          </div>
        </div>
      </div>
    </main>
  );
}
