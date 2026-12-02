"use server";

/**
 * 회의내역(TB_Meeting) 등록·수정·삭제
 * - 그 위원회의 담당자 본인과 총괄만 (canEditComm, 서버에서 다시 판정). 비활성 위원회는 막는다(inactiveCommLock)
 * - 모두 변경 이력(TB_AuditLog)에 남긴다. 삭제는 행을 지우고 지운 내용을 이력에 남긴다.
 */
import { revalidatePath } from "next/cache";
import { AuditAction } from "@/generated/prisma/enums";
import { fail, fromZodError, ok, userAction, type ActionResult } from "@/lib/action-result";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { assertPermission, canEditComm } from "@/lib/permissions";
import { inactiveCommLock } from "@/lib/rules/comm-rules";
import { formatDate } from "@/lib/rules/term";
import { formToObject } from "@/lib/validation/master";
import { MeetingSchema } from "@/lib/validation/meeting";

const TABLE = "TB_Meeting";
const DENIED = "이 위원회의 회의내역을 바꿀 권한이 없습니다.";

/** 회의 등록 */
export async function createMeeting(_prev: unknown, formData: FormData): Promise<ActionResult<{ year: number }>> {
  return userAction(async (actor) => {
    const commId = String(formData.get("comm_id") ?? "");
    const comm = await prisma.tB_Comm.findUnique({ where: { comm_id: commId } });
    if (!comm) return fail("위원회를 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: comm.mng_user_id }), DENIED);
    const locked = inactiveCommLock(comm.comm_activ);
    if (locked) return fail(locked);

    const parsed = MeetingSchema.safeParse(formToObject(formData));
    if (!parsed.success) return fromZodError(parsed.error);

    const created = await prisma.$transaction(async (tx) => {
      const after = await tx.tB_Meeting.create({ data: { ...parsed.data, comm_id: commId } });
      await writeAudit(tx, { userId: actor.userId, action: AuditAction.CREATE, table: TABLE, targetId: after.meeting_id, after });
      return after;
    });
    revalidatePath(`/committees/${commId}`);
    return ok(`회의(${created.meeting_name})를 등록했습니다.`, { year: created.meeting_date.getUTCFullYear() });
  });
}

/** 회의 수정 */
export async function updateMeeting(_prev: unknown, formData: FormData): Promise<ActionResult<{ year: number }>> {
  return userAction(async (actor) => {
    const id = String(formData.get("meeting_id") ?? "");
    const before = await prisma.tB_Meeting.findUnique({ where: { meeting_id: id }, include: { comm: true } });
    if (!before) return fail("회의를 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: before.comm.mng_user_id }), DENIED);
    const locked = inactiveCommLock(before.comm.comm_activ);
    if (locked) return fail(locked);

    const parsed = MeetingSchema.safeParse(formToObject(formData));
    if (!parsed.success) return fromZodError(parsed.error);

    const { comm, ...beforeRow } = before;
    const updated = await prisma.$transaction(async (tx) => {
      const after = await tx.tB_Meeting.update({ where: { meeting_id: id }, data: parsed.data });
      await writeAudit(tx, { userId: actor.userId, action: AuditAction.UPDATE, table: TABLE, targetId: id, before: beforeRow, after });
      return after;
    });
    revalidatePath(`/committees/${comm.comm_id}`);
    return ok("회의 정보를 수정했습니다.", { year: updated.meeting_date.getUTCFullYear() });
  });
}

/** 회의 삭제 — 되돌릴 수 없고, 지운 내용은 변경 이력에 남는다 */
export async function deleteMeeting(id: string): Promise<ActionResult> {
  return userAction(async (actor) => {
    const before = await prisma.tB_Meeting.findUnique({ where: { meeting_id: id }, include: { comm: true } });
    if (!before) return fail("회의를 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: before.comm.mng_user_id }), DENIED);
    const locked = inactiveCommLock(before.comm.comm_activ);
    if (locked) return fail(locked);
    const linked = await prisma.tB_Appoint.count({ where: { meeting_id: id } });
    if (linked > 0) {
      return fail(`이 회의로 위촉된 위촉 기록이 ${linked}건 있어 지울 수 없습니다. 위원 명부에서 그 위촉 건을 먼저 삭제하세요.`);
    }

    const { comm, ...beforeRow } = before;
    await prisma.$transaction(async (tx) => {
      await tx.tB_Meeting.delete({ where: { meeting_id: id } });
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.DELETE,
        table: TABLE,
        targetId: id,
        before: beforeRow,
        note: "완전 삭제",
      });
    });
    revalidatePath(`/committees/${comm.comm_id}`);
    return ok(`회의(${before.meeting_name}, ${formatDate(before.meeting_date)})를 삭제했습니다.`);
  });
}
