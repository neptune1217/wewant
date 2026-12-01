"use server";

/**
 * 통합 검색(Ctrl+K)용 — 위원회 이름 검색.
 * 위원회 목록(이름·소관부서·상태)은 원래 모든 사용자에게 보이는 정보라 범위를 따로 좁히지 않는다.
 * 위원(인물) 검색은 여기서 하지 않고 위원 조회 화면으로 보내, 그 화면의 열람 권한 규칙을 그대로 따른다.
 */
import { prisma } from "@/lib/db";
import { requireUser } from "@/lib/permissions";
import { commStatus, COMM_STATUS_LABEL } from "@/lib/rules/comm-rules";

export type CommitteeHit = { id: string; name: string; dept: string; status: string };

export async function searchCommittees(query: string): Promise<CommitteeHit[]> {
  await requireUser();
  const q = query.trim().slice(0, 50);
  const comms = await prisma.tB_Comm.findMany({
    where: q ? { comm_name: { contains: q } } : {},
    select: { comm_id: true, comm_name: true, comm_activ: true, comm_approved: true, rejected_at: true, dept: { select: { dept_name: true } } },
    orderBy: [{ comm_activ: "desc" }, { comm_name: "asc" }],
    take: 8,
  });
  return comms.map((c) => ({
    id: c.comm_id,
    name: c.comm_name,
    dept: c.dept.dept_name,
    status: COMM_STATUS_LABEL[commStatus({ active: c.comm_activ, approved: c.comm_approved, rejected: c.rejected_at !== null })],
  }));
}
