import { PageCrumbs } from "@/components/layout/shell-context";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { canViewUser, requireUser } from "@/lib/permissions";
import { loadManagedComms, loadRecentActivity, loadUserProfile } from "@/lib/user-info";
import { ActivityTable, ManagedCommList, ProfileList } from "../user-info-sections";

export const metadata: Metadata = { title: "사용자 상세 | 춘천시 위원회·위원 통합관리" };

/**
 * 사용자 상세 — 기본 정보, 담당 위원회, 최근 활동 이력.
 * 총괄은 누구든, 부서 계정은 본인만 (canViewUser). 다른 사람이면 있든 없든 권한 없음으로 보낸다.
 */
export default async function UserDetailPage({ params }: PageProps<"/users/[userId]">) {
  const user = await requireUser();
  const { userId } = await params;
  if (!canViewUser(user, userId)) redirect("/forbidden");

  const profile = await loadUserProfile(userId);
  if (!profile) notFound();
  const [comms, activity] = await Promise.all([loadManagedComms(userId), loadRecentActivity(userId)]);
  const self = user.userId === userId;

  return (
    <>
      <section className="flex max-w-4xl flex-col gap-5">
        <PageCrumbs
          items={
            self
              ? [{ label: "내 정보", href: "/me" }, { label: "활동 이력" }]
              : [{ label: "관리" }, { label: "사용자", href: "/admin/users" }, { label: profile.name }]
          }
        />
        <PageHeader
          title={self ? "내 정보" : `${profile.name} 님 정보`}
          description={self ? "기본 정보, 담당 위원회, 최근 활동 이력입니다." : `${profile.deptName} · ${profile.authName}`}
        />
        <ProfileList profile={profile} />
        <ManagedCommList comms={comms} />
        <ActivityTable rows={activity} />
      </section>
    </>
  );
}
