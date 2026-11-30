import { History, KeyRound } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/permissions";
import { loadManagedComms, loadUserProfile } from "@/lib/user-info";
import { ManagedCommList, ProfileList } from "../users/user-info-sections";

export const metadata: Metadata = { title: "사용자정보 | 춘천시 위원회·위원 통합관리" };

/** 사용자정보 — 본인 정보 열람, 담당 위원회, 비밀번호 변경. 총괄에게는 관리 메뉴(사용자·부서·직위명)가 함께 보인다 */
export default async function MePage() {
  const user = await requireUser();
  const [profile, comms] = await Promise.all([loadUserProfile(user.userId), loadManagedComms(user.userId)]);

  return (
    <>
      <section className="flex max-w-4xl flex-col gap-5">
        <PageHeader
          title="내 정보"
          description="계정 정보 수정(이름·부서·내선·권한)은 총괄담당자가 합니다."
          actions={
            <>
              <Link href={`/users/${user.userId}`} className={buttonVariants({ variant: "ghost" })}>
                <History aria-hidden /> 내 활동 이력
              </Link>
              <Link href="/change-password" className={buttonVariants({ variant: "outline" })}>
                <KeyRound aria-hidden /> 비밀번호 변경
              </Link>
            </>
          }
        />
        {profile && <ProfileList profile={profile} />}
        <ManagedCommList comms={comms} />
      </section>
    </>
  );
}
