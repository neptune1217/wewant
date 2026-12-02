"use client";

/** 상단 바 — 위치 표시(Breadcrumb), 통합 검색(Ctrl+K), 알림, 사용자 메뉴 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Bell,
  ChevronRight,
  ClipboardCheck,
  CircleAlert,
  CircleUserRound,
  Clock,
  Eye,
  EyeOff,
  KeyRound,
  LogOut,
  Menu,
  Search,
  ShieldCheck,
  Undo2,
} from "lucide-react";
import { logoutAction } from "@/app/logout-action";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { NotificationItem } from "@/lib/notifications";
import { cn } from "@/lib/utils";
import { defaultCrumbs } from "./nav-items";
import { useShell } from "./shell-context";

export type TopBarUser = { name: string; deptName: string; authName: string; isAdmin: boolean };

function Breadcrumb({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const { crumbs } = useShell();
  const items = crumbs ?? defaultCrumbs(pathname, isAdmin);
  if (items.length === 0) return null;
  return (
    <nav aria-label="현재 위치" className="min-w-0">
      <ol className="flex min-w-0 items-center gap-1 text-[13px]">
        {items.map((c, i) => {
          const last = i === items.length - 1;
          return (
            <li key={`${c.label}-${i}`} className="flex min-w-0 items-center gap-1">
              {i > 0 && <ChevronRight className="size-3.5 shrink-0 text-muted-foreground/70" aria-hidden />}
              {c.href && !last ? (
                <Link href={c.href} className="truncate text-muted-foreground transition-colors hover:text-brand">
                  {c.label}
                </Link>
              ) : (
                <span className={cn("truncate", last ? "font-medium text-foreground" : "text-muted-foreground")} aria-current={last ? "page" : undefined}>
                  {c.label}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

function SearchButton() {
  const { setPaletteOpen } = useShell();
  return (
    <button
      type="button"
      onClick={() => setPaletteOpen(true)}
      className="flex h-9 w-full max-w-72 items-center gap-2 rounded-md border border-border bg-background px-3 text-[13px] text-muted-foreground transition-colors duration-150 hover:border-brand-soft hover:bg-selected/60 hover:text-foreground"
      aria-label="통합 검색 열기 (Ctrl+K)"
    >
      <Search className="size-4" aria-hidden />
      <span className="hidden flex-1 text-left sm:inline">위원회·화면 검색</span>
      <kbd className="hidden rounded border border-border bg-card px-1.5 font-sans text-[11px] text-muted-foreground sm:inline">Ctrl K</kbd>
    </button>
  );
}

const KIND_ICON = {
  APPROVAL: ClipboardCheck,
  REJECTED: Undo2,
  EXPIRY: Clock,
  OVERDUE: CircleAlert,
  ACCESS: ShieldCheck,
  ACCESS_OK: Eye,
  ACCESS_NO: EyeOff,
} as const;
const KIND_STYLE = {
  APPROVAL: "bg-selected text-brand",
  REJECTED: "bg-danger-soft text-destructive",
  EXPIRY: "bg-warning-soft text-warning",
  OVERDUE: "bg-danger-soft text-destructive",
  ACCESS: "bg-info-soft text-brand-accent",
  ACCESS_OK: "bg-success-soft text-success",
  ACCESS_NO: "bg-muted text-muted-foreground",
} as const;

/** 알림 자동 갱신 간격 — 화면을 보고 있을 때만 */
const NOTIFY_POLL_MS = 60_000;

/**
 * 상단 바는 화면을 옮겨도 다시 그려지지 않으므로(공통 틀), 알림은 따로 다시 불러온다:
 * 화면을 옮길 때 · 창(탭)을 다시 볼 때 · 보고 있는 동안 1분마다.
 * 이 요청은 30분 미사용 로그아웃 시간을 늘리지 않는다(/api/notifications 참고).
 */
function useLiveNotifications(initial: NotificationItem[]) {
  const pathname = usePathname();
  const [items, setItems] = useState(initial);
  const [prevInitial, setPrevInitial] = useState(initial);
  // 서버가 새로 그려 준 값(저장·승인 뒤 등)이 오면 그 값으로 바꾼다
  if (prevInitial !== initial) {
    setPrevInitial(initial);
    setItems(initial);
  }

  useEffect(() => {
    let stopped = false;
    const refresh = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        // 로그인이 끝났으면 서버가 로그인 화면으로 보내라고 답한다. 그 안내를 따라가지 않는다(redirect: "manual") —
        // 따라가면 로그인 화면이 뒤에서 열리며 만료 세션을 먼저 지워, 다음 화면에서 로그아웃 이유를 보여 줄 수 없다
        const res = await fetch("/api/notifications", { cache: "no-store", redirect: "manual" });
        if (!res.ok || !res.headers.get("content-type")?.includes("application/json")) return;
        const next = (await res.json()) as NotificationItem[];
        if (!stopped) setItems(next);
      } catch {
        // 네트워크 오류는 다음 갱신 때 다시 시도
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, NOTIFY_POLL_MS);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [pathname]);

  return items;
}

function Notifications({ items: initialItems }: { items: NotificationItem[] }) {
  const items = useLiveNotifications(initialItems);
  const count = items.length;
  return (
    <Popover>
      <PopoverTrigger
        className="relative grid size-9 place-items-center rounded-md text-muted-foreground transition-colors duration-150 hover:bg-selected hover:text-brand"
        aria-label={count ? `알림 ${count}건` : "알림 없음"}
      >
        <Bell className="size-[18px]" aria-hidden />
        {count > 0 && (
          <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-destructive px-1 text-[10px] leading-4 font-semibold text-white tabular-nums">
            {count > 99 ? "99+" : count}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-80 gap-0 p-0">
        <div className="flex items-center justify-between border-b px-3.5 py-2.5">
          <p className="text-sm font-semibold">알림</p>
          <span className="text-xs text-muted-foreground">승인·반려·열람 요청과 결과 · 임기만료 7일 이내</span>
        </div>
        {count === 0 ? (
          <div className="flex flex-col items-center gap-1.5 px-4 py-8 text-center">
            <Bell className="size-5 text-muted-foreground/60" aria-hidden />
            <p className="text-sm text-muted-foreground">새 알림이 없습니다.</p>
          </div>
        ) : (
          <ul className="max-h-80 overflow-y-auto p-1.5">
            {items.map((n) => {
              const Icon = KIND_ICON[n.kind];
              return (
                <li key={`${n.kind}-${n.id}`}>
                  <Link href={n.href} className="flex items-start gap-2.5 rounded-md px-2 py-2 transition-colors hover:bg-selected">
                    <span className={cn("mt-0.5 grid size-6 shrink-0 place-items-center rounded-md", KIND_STYLE[n.kind])}>
                      <Icon className="size-3.5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-[13px] font-medium text-foreground">{n.title}</span>
                      <span className="truncate text-xs text-muted-foreground">{n.detail}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </PopoverContent>
    </Popover>
  );
}

function UserMenu({ user }: { user: TopBarUser }) {
  const initial = user.name.slice(0, 1);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="flex h-9 items-center gap-2 rounded-md px-1.5 transition-colors duration-150 hover:bg-selected aria-expanded:bg-selected"
        aria-label={`사용자 메뉴: ${user.name}`}
      >
        <span className="grid size-7 place-items-center rounded-full bg-brand text-xs font-semibold text-white">{initial}</span>
        <span className="hidden flex-col items-start leading-tight lg:flex">
          <span className="text-[13px] font-medium text-foreground">{user.name}</span>
          <span className="text-[11px] text-muted-foreground">
            {user.deptName} · {user.authName}
          </span>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel className="flex flex-col gap-0.5 font-normal">
          <span className="text-sm font-medium text-foreground">{user.name}</span>
          <span className="text-xs text-muted-foreground">
            {user.deptName} · {user.authName}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/me">
            <CircleUserRound aria-hidden /> 내 정보
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/change-password">
            <KeyRound aria-hidden /> 비밀번호 변경
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <form action={logoutAction}>
          <DropdownMenuItem asChild>
            <button type="submit" className="w-full">
              <LogOut aria-hidden /> 로그아웃
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function TopBar({ user, notifications }: { user: TopBarUser; notifications: NotificationItem[] }) {
  const { setMobileOpen } = useShell();
  return (
    <header className="sticky top-0 z-30 flex h-14 shrink-0 items-center gap-3 border-b border-border bg-background/85 px-4 backdrop-blur-md supports-backdrop-filter:bg-background/75 sm:px-6">
      <button
        type="button"
        onClick={() => setMobileOpen(true)}
        className="grid size-9 place-items-center rounded-md text-muted-foreground hover:bg-selected hover:text-brand md:hidden"
        aria-label="메뉴 열기"
      >
        <Menu className="size-5" aria-hidden />
      </button>
      <div className="min-w-0 flex-1">
        <Breadcrumb isAdmin={user.isAdmin} />
      </div>
      <div className="flex flex-1 justify-end">
        <SearchButton />
      </div>
      <div className="flex items-center gap-1">
        <Notifications items={notifications} />
        <UserMenu user={user} />
      </div>
    </header>
  );
}
