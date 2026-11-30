import { House, ShieldX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/permissions";

export const metadata: Metadata = { title: "접근 권한 없음 | 춘천시 위원회·위원 통합관리" };

/** 권한이 없는 화면에 들어왔을 때 보여 주는 안내 */
export default async function ForbiddenPage() {
  await requireUser();
  return (
    <section className="flex justify-center py-16">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-lg border border-border bg-card px-10 py-12 text-center">
        <span className="grid size-12 place-items-center rounded-full bg-selected text-brand">
          <ShieldX className="size-6" aria-hidden />
        </span>
        <h1 className="text-xl font-semibold tracking-[-0.01em]">접근 권한이 없습니다</h1>
        <p className="text-[13px] text-muted-foreground">
          이 화면은 볼 수 있는 권한이 없습니다. 관리 화면은 총괄담당자만, 다른 사람의 정보는 본인과 총괄담당자만 볼 수 있습니다.
        </p>
        <Link href="/" className={buttonVariants({ variant: "outline" }) + " mt-2"}>
          <House aria-hidden /> 홈으로
        </Link>
      </div>
    </section>
  );
}
