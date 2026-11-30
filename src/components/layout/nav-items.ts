/** 사이드바·통합 검색이 함께 쓰는 메뉴 목록 (관리 메뉴는 총괄에게만) */
import {
  BadgeCheck,
  Building2,
  ChartColumn,
  CircleUserRound,
  House,
  Landmark,
  UserCog,
  Users,
  UserSearch,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon; keywords?: string };
export type NavGroup = { label: string; adminOnly?: boolean; items: NavItem[] };

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "업무",
    items: [
      { href: "/", label: "홈", icon: House, keywords: "대시보드 임기만료 알림" },
      { href: "/committees", label: "위원회", icon: Landmark, keywords: "위원회 목록 명부" },
      { href: "/members", label: "위원 조회", icon: Users, keywords: "위원 검색 엑셀 내보내기 필터" },
      { href: "/committees/duplicates", label: "중복위촉 조회", icon: UserSearch, keywords: "중복 위촉 겸직" },
      { href: "/stats", label: "통계", icon: ChartColumn, keywords: "통계 차트 분포" },
    ],
  },
  {
    label: "내 계정",
    items: [{ href: "/me", label: "내 정보", icon: CircleUserRound, keywords: "사용자정보 비밀번호" }],
  },
  {
    label: "관리",
    adminOnly: true,
    items: [
      { href: "/admin/users", label: "사용자", icon: UserCog, keywords: "사용자 관리 계정 잠금" },
      { href: "/admin/depts", label: "부서", icon: Building2, keywords: "부서 관리 조직" },
      { href: "/admin/positions", label: "위원회 직위명", icon: BadgeCheck, keywords: "직위명 위원장 위원" },
    ],
  },
];

export function visibleGroups(isAdmin: boolean): NavGroup[] {
  return NAV_GROUPS.filter((g) => isAdmin || !g.adminOnly);
}

/** 지금 주소에 맞는 메뉴 (가장 길게 맞는 것 — /committees/duplicates는 "위원회"가 아니라 "중복위촉 조회") */
export function activeHref(pathname: string, isAdmin: boolean): string | null {
  let best: string | null = null;
  for (const g of visibleGroups(isAdmin)) {
    for (const i of g.items) {
      const hit = i.href === "/" ? pathname === "/" : pathname === i.href || pathname.startsWith(`${i.href}/`);
      if (hit && (!best || i.href.length > best.length)) best = i.href;
    }
  }
  // 사용자 상세(/users/...)는 총괄이면 "사용자", 아니면 "내 정보"
  if (!best && pathname.startsWith("/users/")) best = isAdmin ? "/admin/users" : "/me";
  return best;
}

/** 주소로 만드는 기본 위치 표시 */
export function defaultCrumbs(pathname: string, isAdmin: boolean): { label: string; href?: string }[] {
  const href = activeHref(pathname, isAdmin);
  for (const g of visibleGroups(isAdmin)) {
    const item = g.items.find((i) => i.href === href);
    if (item) return g.label === "관리" ? [{ label: "관리" }, { label: item.label, href: item.href }] : [{ label: item.label, href: item.href }];
  }
  if (pathname === "/forbidden") return [{ label: "접근 권한 없음" }];
  return [];
}
