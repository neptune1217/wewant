/** 위원회 등록·수정 대화상자의 선택지를 서버에서 만든다 */
import "server-only";
import { prisma } from "@/lib/db";
import { isAdmin, type CurrentUser } from "@/lib/permissions";
import type { TB_Comm } from "@/generated/prisma/client";
import type { CommEditPayload, CommFormOptions } from "./comm-form";

export const deptLabel = (d: { dept_name: string; parent: { dept_name: string } | null }) =>
  d.parent ? `${d.parent.dept_name} > ${d.dept_name}` : d.dept_name;

/** 수정 대화상자에 채울 값 (편집 권한이 있는 위원회만 부른다) */
export function toCommEditPayload(c: TB_Comm): CommEditPayload {
  return {
    id: c.comm_id,
    comm_name: c.comm_name,
    dept_id: c.dept_id,
    mng_user_id: c.mng_user_id,
    inst_basis: c.inst_basis,
    inst_type: c.inst_type,
    legal_1: c.legal_1,
    legal_2: c.legal_2,
    op_type: c.op_type,
    member_cap: c.member_cap,
    member_cap_min: c.member_cap_min,
    term_mode: c.term_mode,
    term_yr: c.term_yr,
    reappoint_num: c.reappoint_num,
  };
}

export async function loadCommFormOptions(user: CurrentUser): Promise<CommFormOptions> {
  const admin = isAdmin(user);
  const [depts, managers] = await Promise.all([
    prisma.tB_Dept.findMany({ where: { dept_activ: true }, include: { parent: true } }),
    // 담당자 후보는 총괄에게만 필요하다 (부서 계정은 본인 고정)
    admin
      ? prisma.tB_User.findMany({
          where: { user_activ: true },
          include: { dept: true },
          orderBy: { user_name: "asc" },
        })
      : Promise.resolve([]),
  ]);
  return {
    isAdmin: admin,
    me: { id: user.userId, name: user.name },
    defaultDeptId: user.deptId,
    // 부서코드(d00001…) 순서 — 조직도 순서와 같게
    deptOptions: depts
      .sort((a, b) => a.dept_id.localeCompare(b.dept_id))
      .map((d) => ({ value: d.dept_id, label: deptLabel(d) })),
    managerOptions: managers.map((u) => ({
      value: u.id,
      label: `${u.user_name} (${u.dept.dept_name})`,
    })),
  };
}
