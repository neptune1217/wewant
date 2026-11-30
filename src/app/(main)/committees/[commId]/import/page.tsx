import { PageCrumbs } from "@/components/layout/shell-context";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { getCommAccess } from "@/lib/permissions";
import { MAX_IMPORT_ROWS } from "@/lib/rules/import-rules";
import { ImportForm } from "./import-form";

export const metadata: Metadata = { title: "엑셀로 일괄 등록 | 춘천시 위원회·위원 통합관리" };

/** 위원 명부 엑셀 일괄 등록 — 그 위원회의 담당자와 총괄만 */
export default async function ImportPage({ params }: PageProps<"/committees/[commId]/import">) {
  const { commId } = await params;
  const access = await getCommAccess(commId);
  if (!access) notFound();
  if (!access.canEdit) redirect("/forbidden");
  const { comm } = access;

  return (
    <section className="flex max-w-5xl flex-col gap-5">
      <PageCrumbs
        items={[
          { label: "위원회", href: "/committees" },
          { label: comm.comm_name, href: `/committees/${commId}` },
          { label: "엑셀로 일괄 등록" },
        ]}
      />
      <PageHeader
        title="엑셀로 일괄 등록"
        description={`${comm.comm_name} — 재임 중인 위원을 한 번에 위촉합니다. 오류 행은 사유와 함께 보여 주고 반영하지 않으며, 정상·경고 행만 반영합니다.`}
      />

      {!comm.comm_activ ? (
        <p className="rounded-lg border border-border bg-card p-5 text-sm text-muted-foreground">비활성 위원회에는 가져올 수 없습니다.</p>
      ) : (
        <>
          <section className="flex flex-col gap-2 rounded-lg border border-border bg-card p-5">
            <h2 className="text-section-title">① 표준 양식 내려받기</h2>
            <p className="text-sm text-muted-foreground">
              첫 시트에 한 줄에 한 명씩 적습니다(최대 {MAX_IMPORT_ROWS}행). 둘째 시트에 칸별 작성 방법과 고를 수 있는 값이
              있습니다. 성명·생년월일이 같은 기존 인물은 그 인물로 연결합니다.
            </p>
            <div>
              {/* 파일 내려받기는 화면 이동이 아니므로 일반 링크(a) */}
              <a href={`/committees/${commId}/import/template`} className={buttonVariants({ variant: "outline" })}>
                양식 내려받기
              </a>
            </div>
          </section>
          <ImportForm commId={commId} />
        </>
      )}
    </section>
  );
}
