"use client";

/** 왼쪽 사이드바 — 딥인디고. 접기(이 PC에 기억), 좁은 화면에서는 덮개처럼 열림 */
import Link from "next/link";
import { usePathname } from "next/navigation";
import { PanelLeftClose, PanelLeftOpen, X } from "lucide-react";
import { useEffect } from "react";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { activeHref, visibleGroups } from "./nav-items";
import { useShell } from "./shell-context";

function BrandMark({ collapsed }: { collapsed: boolean }) {
  return (
    <Link href="/" className="flex items-center gap-2.5 rounded-md px-1 py-1 outline-offset-2 focus-visible:outline-sidebar-ring">
      <span
        aria-hidden
        className="grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-white/25 to-white/5 text-sm font-bold text-white ring-1 ring-white/20"
      >
        W
      </span>
      {!collapsed && (
        <span className="flex min-w-0 flex-col leading-tight">
          <span className="text-[15px] font-semibold tracking-[-0.01em] text-white">WeWant</span>
          <span className="truncate text-[11px] text-sidebar-muted">춘천시 위원회·위원 통합관리</span>
        </span>
      )}
    </Link>
  );
}

export function AppSidebar({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const { collapsed, toggleCollapsed, mobileOpen, setMobileOpen } = useShell();
  const active = activeHref(pathname, isAdmin);

  // 화면을 옮기면 좁은 화면용 사이드바는 닫는다
  useEffect(() => {
    setMobileOpen(false);
  }, [pathname, setMobileOpen]);

  // c: 접힌 모양으로 그릴지 (좁은 화면 덮개에서는 항상 펼친 모양)
  const renderNav = (c: boolean) => (
    <TooltipProvider delayDuration={200}>
      <nav aria-label="주 메뉴" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 py-4">
        {visibleGroups(isAdmin).map((group) => (
          <div key={group.label} className="flex flex-col gap-0.5">
            {!c && (
              <p className="px-2.5 pb-1 text-[11px] font-medium tracking-wide text-sidebar-muted">{group.label}</p>
            )}
            {group.items.map((item) => {
              const isActive = item.href === active;
              const link = (
                <Link
                  href={item.href}
                  aria-current={isActive ? "page" : undefined}
                  className={cn(
                    "group flex h-9 items-center gap-2.5 rounded-md px-2.5 text-[13.5px] font-medium text-sidebar-foreground transition-colors duration-150 outline-offset-1 hover:bg-sidebar-accent hover:text-white focus-visible:outline-sidebar-ring",
                    isActive && "bg-sidebar-primary text-white shadow-[inset_2px_0_0_0_#fff]",
                    c && "justify-center px-0",
                  )}
                >
                  <item.icon className={cn("size-[18px] shrink-0 opacity-80 group-hover:opacity-100", isActive && "opacity-100")} aria-hidden />
                  {!c && <span className="truncate">{item.label}</span>}
                  {c && <span className="sr-only">{item.label}</span>}
                </Link>
              );
              return c ? (
                <Tooltip key={item.href}>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right">{item.label}</TooltipContent>
                </Tooltip>
              ) : (
                <div key={item.href}>{link}</div>
              );
            })}
          </div>
        ))}
      </nav>
    </TooltipProvider>
  );

  return (
    <>
      {/* 넓은 화면: 고정 사이드바 */}
      <aside
        className={cn(
          "sticky top-0 hidden h-screen shrink-0 flex-col border-r border-sidebar-border bg-sidebar bg-gradient-to-b from-brand to-brand-navy transition-[width] duration-200 md:flex",
          collapsed ? "w-[68px]" : "w-60",
        )}
      >
        <div className={cn("flex h-14 items-center border-b border-sidebar-border px-3", collapsed && "justify-center")}>
          <BrandMark collapsed={collapsed} />
        </div>
        {renderNav(collapsed)}
        <div className="border-t border-sidebar-border p-3">
          <button
            type="button"
            onClick={toggleCollapsed}
            className={cn(
              "flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-[13px] text-sidebar-muted transition-colors duration-150 hover:bg-sidebar-accent hover:text-white focus-visible:outline-sidebar-ring",
              collapsed && "justify-center px-0",
            )}
            aria-label={collapsed ? "사이드바 펼치기" : "사이드바 접기"}
          >
            {collapsed ? <PanelLeftOpen className="size-[18px]" aria-hidden /> : <PanelLeftClose className="size-[18px]" aria-hidden />}
            {!collapsed && "메뉴 접기"}
          </button>
        </div>
      </aside>

      {/* 좁은 화면: 덮개 사이드바 */}
      {mobileOpen && (
        <div className="fixed inset-0 z-40 md:hidden" role="dialog" aria-modal="true" aria-label="주 메뉴">
          <button
            type="button"
            className="absolute inset-0 bg-brand-navy/40 backdrop-blur-[2px]"
            aria-label="메뉴 닫기"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative flex h-full w-64 flex-col bg-gradient-to-b from-brand to-brand-navy shadow-2xl">
            <div className="flex h-14 items-center justify-between border-b border-sidebar-border px-3">
              <BrandMark collapsed={false} />
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="grid size-8 place-items-center rounded-md text-sidebar-muted hover:bg-sidebar-accent hover:text-white"
                aria-label="메뉴 닫기"
              >
                <X className="size-4" aria-hidden />
              </button>
            </div>
            {renderNav(false)}
          </aside>
        </div>
      )}
    </>
  );
}
