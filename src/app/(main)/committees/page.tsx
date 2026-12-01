import { UserSearch, Users } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { INST_BASIS_LABEL, INST_TYPE_LABEL, OP_TYPE_LABEL } from "@/lib/enum-labels";
import { canEditComm, canViewCommDetail, isAdmin, requireUser, todayKST } from "@/lib/permissions";
import { accessStatus } from "@/lib/rules/access-rules";
import { commStatus, isUnderCapacity } from "@/lib/rules/comm-rules";
import { commDeleteBlock } from "@/lib/rules/delete-rules";
import { formatDate } from "@/lib/rules/term";
import type { CommEditPayload } from "./comm-form";
import { deptLabel, loadCommFormOptions, toCommEditPayload } from "./comm-options";
import { CommitteesTable, type CommRow } from "./committees-table";

export const metadata: Metadata = { title: "위원회 | 춘천시 위원회·위원 통합관리" };

/**
 * 위원회 목록 — 모든 사용자에게 기본 정보만 보여 준다.
 * 근거·임기 등 상세 값은 편집 권한이 있는 위원회만 화면으로 보낸다(수정 대화상자용).
 */
export default async function CommitteesPage() {
  const user = await requireUser();
  const today = todayKST();

  const [comms, myGrants, formOptions, appointTotals, meetingTotals] = await Promise.all([
    prisma.tB_Comm.findMany({
      orderBy: { comm_id: "asc" },
      include: {
        dept: { include: { parent: true } },
        mng_user: true,
        _count: { select: { appoints: { where: { appoint_activ: true } } } },
      },
    }),
    prisma.tB_AccessReq.findMany({
      where: { req_user_id: user.userId },
      select: { req_id: true, comm_id: true, req_user_id: true, req_status: true, req_at: true, view_until: true },
    }),
    loadCommFormOptions(user),
    // 해촉 포함 위촉 기록 수 — 0이면 잘못 입력으로 삭제할 수 있다
    prisma.tB_Appoint.groupBy({ by: ["comm_id"], _count: { _all: true } }),
    prisma.tB_Meeting.groupBy({ by: ["comm_id"], _count: { _all: true } }),
  ]);
  const appointTotalOf = new Map(appointTotals.map((g) => [g.comm_id, g._count._all]));
  const meetingTotalOf = new Map(meetingTotals.map((g) => [g.comm_id, g._count._all]));

  const rows: CommRow[] = comms.map((c) => {
    const ref = { mngUserId: c.mng_user_id };
    const grants = myGrants
      .filter((g) => g.comm_id === c.comm_id)
      .map((g) => ({ reqUserId: g.req_user_id, status: g.req_status, viewUntil: g.view_until }));
    const canEdit = canEditComm(user, ref);
    const mine = myGrants.filter((g) => g.comm_id === c.comm_id);
    const access = canEdit
      ? null
      : accessStatus(
          mine.map((g) => ({ reqId: g.req_id, status: g.req_status, reqAt: g.req_at, viewUntil: g.view_until })),
          today,
        );
    const status = commStatus({ active: c.comm_activ, approved: c.comm_approved, rejected: c.rejected_at !== null });
    const edit: CommEditPayload | undefined = canEdit ? toCommEditPayload(c) : undefined;
    return {
      id: c.comm_id,
      name: c.comm_name,
      deptId: c.dept_id,
      deptLabel: deptLabel(c.dept),
      mngName: c.mng_user.user_name,
      mine: c.mng_user_id === user.userId ? "Y" : "N",
      instBasis: c.inst_basis,
      instBasisLabel: INST_BASIS_LABEL[c.inst_basis],
      instType: c.inst_type,
      instTypeLabel: INST_TYPE_LABEL[c.inst_type],
      opType: c.op_type,
      opTypeLabel: OP_TYPE_LABEL[c.op_type],
      capacity: `${c._count.appoints} / ${c.member_cap_min === null ? "" : `${c.member_cap_min}~`}${c.member_cap}`,
      underCapacity: c.comm_activ && isUnderCapacity(c._count.appoints, c.member_cap_min),
      status,
      active: c.comm_activ,
      canView: canViewCommDetail(user, ref, grants, today),
      accessKind: access?.kind ?? "NONE",
      accessUntil: access?.viewUntil ? formatDate(access.viewUntil) : null,
      canEdit,
      canDelete: canEdit && commDeleteBlock(appointTotalOf.get(c.comm_id) ?? 0, meetingTotalOf.get(c.comm_id) ?? 0) === null,
      edit,
      currentLabels: canEdit ? { dept: c.dept.dept_name, manager: c.mng_user.user_name } : undefined,
    };
  });

  const deptFilterOptions = [...new Map(rows.map((r) => [r.deptId, r.deptLabel])).entries()]
    .map(([value, label]) => ({ value, label }))
    .sort((a, b) => a.value.localeCompare(b.value)); // 부서코드 순
  const pendingCount = rows.filter((r) => r.status === "PENDING").length;

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        title="위원회"
        description={
          isAdmin(user)
            ? "모든 위원회를 관리할 수 있습니다."
            : "본인이 담당자인 위원회만 수정할 수 있습니다. 다른 위원회는 기본 정보만 보입니다."
        }
        actions={
          <>
            <Link href="/members" className={buttonVariants({ variant: "outline" })}>
              <Users aria-hidden /> 위원 조회
            </Link>
            <Link href="/committees/duplicates" className={buttonVariants({ variant: "outline" })}>
              <UserSearch aria-hidden /> 중복위촉 조회
            </Link>
          </>
        }
      />
      {isAdmin(user) && pendingCount > 0 && (
        <p className="rounded-md border border-warning/25 bg-warning-soft text-warning px-3 py-2 text-sm">
          승인 대기 중인 위원회가 {pendingCount}건 있습니다. 상태 필터에서 &quot;승인 대기&quot;를 고르면 모아 볼 수 있습니다.
        </p>
      )}
      <CommitteesTable
        rows={rows}
        isAdmin={isAdmin(user)}
        deptFilterOptions={deptFilterOptions}
        formOptions={formOptions}
      />
    </section>
  );
}
