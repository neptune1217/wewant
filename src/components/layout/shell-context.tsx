"use client";

/**
 * 화면 틀(사이드바·상단 바) 공유 상태
 * - collapsed: 사이드바 접힘 (이 PC의 브라우저에 기억)
 * - mobileOpen: 좁은 화면에서 사이드바 펼침
 * - crumbs: 화면이 정한 위치 표시(Breadcrumb). 정하지 않으면 주소로 기본값을 만든다
 * - paletteOpen: Ctrl+K 통합 검색
 */
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

export type Crumb = { label: string; href?: string };

type ShellState = {
  collapsed: boolean;
  toggleCollapsed: () => void;
  mobileOpen: boolean;
  setMobileOpen: (open: boolean) => void;
  crumbs: Crumb[] | null;
  setCrumbs: (crumbs: Crumb[] | null) => void;
  paletteOpen: boolean;
  setPaletteOpen: (open: boolean) => void;
};

const ShellContext = createContext<ShellState | null>(null);
const STORAGE_KEY = "wewant.sidebar.collapsed";

export function ShellProvider({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [crumbs, setCrumbs] = useState<Crumb[] | null>(null);
  const [paletteOpen, setPaletteOpen] = useState(false);

  // 접힘 상태 불러오기 (저장소를 못 쓰는 환경이면 펼친 상태로)
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- 저장된 값을 화면이 붙은 뒤 한 번 읽는다
      if (localStorage.getItem(STORAGE_KEY) === "1") setCollapsed(true);
    } catch {}
  }, []);

  const toggleCollapsed = useCallback(() => {
    setCollapsed((c) => {
      try {
        localStorage.setItem(STORAGE_KEY, c ? "0" : "1");
      } catch {}
      return !c;
    });
  }, []);

  // Ctrl+K (Mac은 ⌘K) — 통합 검색 열기/닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <ShellContext.Provider
      value={{ collapsed, toggleCollapsed, mobileOpen, setMobileOpen, crumbs, setCrumbs, paletteOpen, setPaletteOpen }}
    >
      {children}
    </ShellContext.Provider>
  );
}

export function useShell(): ShellState {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error("ShellProvider 안에서만 쓸 수 있습니다.");
  return ctx;
}

/** 화면에서 위치 표시를 정한다 (예: 위원회 › 주요업무평가위원회). 화면을 떠나면 기본값으로 돌아간다 */
export function PageCrumbs({ items }: { items: Crumb[] }) {
  const { setCrumbs } = useShell();
  const key = JSON.stringify(items);
  useEffect(() => {
    setCrumbs(JSON.parse(key) as Crumb[]);
    return () => setCrumbs(null);
  }, [key, setCrumbs]);
  return null;
}
