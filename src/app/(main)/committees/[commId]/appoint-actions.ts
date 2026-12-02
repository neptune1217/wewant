"use server";

/**
 * 위촉(TB_Appoint) 업무 흐름 — 신규 위촉, 해촉, 연임, 위원회 내 직위 변경, 소속직위 변경, 삭제(잘못 입력)
 * - 권한: 그 위원회의 담당자 본인과 총괄만 (canEditComm)
 * - 정원 초과·연임 가능횟수 초과·중복위촉(위촉직 4개 이상)은 경고만 하고, 확인하면 저장한다
 * - 소속직위 변경은 TB_Pos 행을 고치지 않고 위촉 건의 pos_id만 바꾼다 (데이터모델 "직위 변경 규칙")
 */
import { revalidatePath } from "next/cache";
import { AppointKind, AppointType, AuditAction, EndReason } from "@/generated/prisma/enums";
import { fail, fromZodError, needsConfirm, ok, userAction, type ActionResult } from "@/lib/action-result";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { currentAppointedCount } from "@/lib/duplicates";
import { inactiveCommLock } from "@/lib/rules/comm-rules";
import { assertPermission, canEditComm } from "@/lib/permissions";
import {
  capacityWarning,
  checkDismissDate,
  reappointCount,
  reappointWarning,
  shouldDeactivatePos,
  type AppointLite,
} from "@/lib/rules/appoint-rules";
import { appointDeletePlan, orphanCleanup } from "@/lib/rules/delete-rules";
import { newAppointDupWarning } from "@/lib/rules/duplicate-rules";
import { nextTermDates, positionChangeDates } from "@/lib/rules/term";
import { meetingAppointError, reappointBlock, resolveExpireDueByMode, termModeWarning } from "@/lib/rules/term-mode-rules";
import {
  ApposChangeSchema,
  DismissSchema,
  MeetingDismissSchema,
  NewAppointSchema,
  PosChangeSchema,
  ReappointSchema,
} from "@/lib/validation/appoint";
import { formToObject } from "@/lib/validation/master";

const TABLE = "TB_Appoint";
const NO_PERMISSION = "이 위원회의 위원을 관리할 권한이 없습니다.";

const refresh = (commId: string) => {
  revalidatePath(`/committees/${commId}`);
  revalidatePath("/committees");
};

/** 위촉 건과 위원회·소속직위를 함께 읽는다 */
const loadAppoint = (appointId: string) =>
  prisma.tB_Appoint.findUnique({
    where: { appoint_id: appointId },
    include: { comm: true, pos: true },
  });

/** 같은 위원회·같은 인물의 위촉 건들 (연임횟수 계산용) */
async function personAppointsInComm(commId: string, personId: string): Promise<AppointLite[]> {
  const rows = await prisma.tB_Appoint.findMany({
    where: { comm_id: commId, pos: { person_id: personId } },
    include: { pos: { select: { person_id: true } } },
  });
  return rows.map((a) => ({
    appointId: a.appoint_id,
    commId: a.comm_id,
    personId: a.pos.person_id,
    apposId: a.appos_id,
    type: a.appoint_type,
    kind: a.appoint_kind,
    start: a.appoint_start,
    end: a.appoint_end,
    active: a.appoint_activ,
  }));
}

/** 신규 위촉 (신규 또는 보궐) */
export async function createAppoint(_prev: unknown, formData: FormData): Promise<ActionResult<{ appointId: string }>> {
  return userAction(async (actor) => {
    const parsed = NewAppointSchema.safeParse(formToObject(formData));
    if (!parsed.success) return fromZodError(parsed.error);
    const input = parsed.data;

    const comm = await prisma.tB_Comm.findUnique({ where: { comm_id: input.comm_id } });
    if (!comm) return fail("위원회를 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: comm.mng_user_id }), NO_PERMISSION);
    const locked = inactiveCommLock(comm.comm_activ);
    if (locked) return fail(locked);

    const [pos, appos] = await Promise.all([
      prisma.tB_Pos.findUnique({ where: { pos_id: input.pos_id }, include: { person: true } }),
      prisma.tB_Ap_Position.findUnique({ where: { appos_id: input.appos_id } }),
    ]);
    if (!pos || !pos.pos_activ || !pos.person.person_activ) {
      return fail("사용할 수 없는 소속직위입니다.", { pos_id: "다시 고르세요." });
    }
    if (!appos || !appos.appos_activ) {
      return fail("사용할 수 없는 위원회 내 직위입니다.", { appos_id: "다시 고르세요." });
    }

    const already = await prisma.tB_Appoint.findFirst({
      where: { comm_id: comm.comm_id, appoint_activ: true, pos: { person_id: pos.person_id } },
    });
    if (already) return fail(`${pos.person.person_name} 님은 이미 이 위원회에 재임 중입니다.`);

    // 회의별 위촉: 어느 회의 때문인지 필수, 그 위원회의 회의여야 한다
    const meetingError = meetingAppointError(comm.term_mode, input.appoint_type, input.meeting_id);
    if (meetingError) return fail(meetingError, { meeting_id: meetingError });
    const meetingId = comm.term_mode === "PER_MEETING" && input.appoint_type === "APPOINTED" ? input.meeting_id : null;
    if (meetingId) {
      const meeting = await prisma.tB_Meeting.findUnique({ where: { meeting_id: meetingId } });
      if (!meeting || meeting.comm_id !== comm.comm_id) return fail("이 위원회의 회의가 아닙니다.", { meeting_id: "다시 고르세요." });
    }

    const expire = resolveExpireDueByMode({
      mode: comm.term_mode,
      appointType: input.appoint_type,
      start: input.appoint_start,
      termYr: comm.term_yr,
      manual: input.expire_due,
    });
    if ("error" in expire) return fail(expire.error, { expire_due: expire.error });

    const [currentCount, dupCount] = await Promise.all([
      prisma.tB_Appoint.count({ where: { comm_id: comm.comm_id, appoint_activ: true } }),
      currentAppointedCount(pos.person_id),
    ]);
    const warnings = [
      capacityWarning(currentCount, comm.member_cap, comm.member_cap_min),
      newAppointDupWarning(dupCount, input.appoint_type),
      termModeWarning(comm.term_mode, input.appoint_type),
    ].filter((w): w is string => !!w);
    if (warnings.length && !input.confirm_warnings) return needsConfirm(warnings);

    const created = await prisma.$transaction(async (tx) => {
      const a = await tx.tB_Appoint.create({
        data: {
          comm_id: comm.comm_id,
          pos_id: pos.pos_id,
          appos_id: appos.appos_id,
          appoint_type: input.appoint_type,
          appoint_kind: input.appoint_kind,
          appoint_start: input.appoint_start,
          expire_due: expire.expireDue,
          meeting_id: meetingId,
          appoint_activ: true,
        },
      });
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.CREATE,
        table: TABLE,
        targetId: a.appoint_id,
        after: { ...a, person_id: pos.person_id, warnings },
      });
      return a;
    });
    refresh(comm.comm_id);
    return ok(`${pos.person.person_name} 님을 위촉했습니다.`, { appointId: created.appoint_id });
  });
}

/** 해촉 — 실제 해촉일과 사유를 기록하고 재임 중을 끈다 (행은 지우지 않는다) */
export async function dismissAppoint(_prev: unknown, formData: FormData): Promise<ActionResult> {
  return userAction(async (actor) => {
    const parsed = DismissSchema.safeParse(formToObject(formData));
    if (!parsed.success) return fromZodError(parsed.error);
    const input = parsed.data;

    const before = await loadAppoint(input.appoint_id);
    if (!before) return fail("위촉 건을 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: before.comm.mng_user_id }), NO_PERMISSION);
    const locked = inactiveCommLock(before.comm.comm_activ);
    if (locked) return fail(locked);
    if (!before.appoint_activ) return fail("이미 해촉된 위촉 건입니다.");
    const dateError = checkDismissDate(before.appoint_start, input.appoint_end);
    if (dateError) return fail(dateError, { appoint_end: dateError });

    await prisma.$transaction(async (tx) => {
      const after = await tx.tB_Appoint.update({
        where: { appoint_id: before.appoint_id },
        data: { appoint_end: input.appoint_end, end_reason: input.end_reason, appoint_activ: false },
      });
      const { comm: _c, pos: _p, ...beforeRow } = before;
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.UPDATE,
        table: TABLE,
        targetId: before.appoint_id,
        before: beforeRow,
        after,
        note: "해촉",
      });
    });
    refresh(before.comm_id);
    return ok("해촉 처리했습니다.");
  });
}

/**
 * 회의 종료 일괄 해촉 (회의별 위촉 위원회) — 그 회의로 위촉된 재임 중 위원을 한꺼번에 해촉한다.
 * 사유는 임기만료, 이력 note "회의 종료 일괄 해촉". 해촉일이 어느 한 사람의 위촉일보다 이르면 전부 거부.
 */
export async function dismissByMeeting(_prev: unknown, formData: FormData): Promise<ActionResult> {
  return userAction(async (actor) => {
    const parsed = MeetingDismissSchema.safeParse(formToObject(formData));
    if (!parsed.success) return fromZodError(parsed.error);
    const input = parsed.data;

    const meeting = await prisma.tB_Meeting.findUnique({ where: { meeting_id: input.meeting_id }, include: { comm: true } });
    if (!meeting) return fail("회의를 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: meeting.comm.mng_user_id }), NO_PERMISSION);
    const locked = inactiveCommLock(meeting.comm.comm_activ);
    if (locked) return fail(locked);

    const targets = await prisma.tB_Appoint.findMany({
      where: { meeting_id: meeting.meeting_id, appoint_activ: true },
      include: { pos: { include: { person: { select: { person_name: true } } } } },
    });
    if (targets.length === 0) return fail("이 회의로 위촉되어 재임 중인 위원이 없습니다.");
    const tooEarly = targets.find((t) => checkDismissDate(t.appoint_start, input.appoint_end));
    if (tooEarly) {
      const msg = `해촉일은 모든 위원의 위촉일과 같거나 이후여야 합니다(${tooEarly.pos.person.person_name} 님 위촉일보다 이릅니다).`;
      return fail(msg, { appoint_end: msg });
    }

    await prisma.$transaction(async (tx) => {
      for (const t of targets) {
        const after = await tx.tB_Appoint.update({
          where: { appoint_id: t.appoint_id },
          data: { appoint_end: input.appoint_end, end_reason: EndReason.EXPIRED, appoint_activ: false },
        });
        const { pos: _p, ...beforeRow } = t;
        await writeAudit(tx, {
          userId: actor.userId,
          action: AuditAction.UPDATE,
          table: TABLE,
          targetId: t.appoint_id,
          before: beforeRow,
          after,
          note: `회의 종료 일괄 해촉 (${meeting.meeting_name}, ${meeting.meeting_id})`,
        });
      }
    });
    refresh(meeting.comm_id);
    return ok(`${meeting.meeting_name} — ${targets.length}명을 해촉했습니다.`);
  });
}

/** 연임 — 현재 건을 만료 예정일에 임기만료로 끝내고, 다음 날부터 새 임기 건을 만든다 */
export async function reappoint(_prev: unknown, formData: FormData): Promise<ActionResult> {
  return userAction(async (actor) => {
    const parsed = ReappointSchema.safeParse(formToObject(formData));
    if (!parsed.success) return fromZodError(parsed.error);

    const before = await loadAppoint(parsed.data.appoint_id);
    if (!before) return fail("위촉 건을 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: before.comm.mng_user_id }), NO_PERMISSION);
    const locked = inactiveCommLock(before.comm.comm_activ);
    if (locked) return fail(locked);
    if (!before.appoint_activ) return fail("해촉된 위촉 건은 연임할 수 없습니다.");
    if (before.appoint_type !== AppointType.APPOINTED) return fail("당연직은 연임 대상이 아닙니다.");
    const noReappoint = reappointBlock(before.comm.term_mode);
    if (noReappoint || !before.comm.term_yr || before.comm.reappoint_num === null) {
      return fail(noReappoint ?? "위원회의 임기·연임 정보가 없습니다.");
    }

    const next = nextTermDates(before.expire_due, before.comm.term_yr);
    if ("error" in next) return fail(next.error);

    // 지금 연임하려는 건까지의 연속 임기 연임횟수 (공백 후 신규 위촉이면 0회부터)
    const countSoFar = reappointCount(
      await personAppointsInComm(before.comm_id, before.pos.person_id),
      before.comm_id,
      before.pos.person_id,
      before.appoint_id,
    );
    const warnings = [reappointWarning(countSoFar, before.comm.reappoint_num)].filter((w): w is string => !!w);
    if (warnings.length && !parsed.data.confirm_warnings) return needsConfirm(warnings);

    await prisma.$transaction(async (tx) => {
      const ended = await tx.tB_Appoint.update({
        where: { appoint_id: before.appoint_id },
        data: { appoint_end: before.expire_due, end_reason: EndReason.EXPIRED, appoint_activ: false },
      });
      const created = await tx.tB_Appoint.create({
        data: {
          comm_id: before.comm_id,
          pos_id: before.pos_id,
          appos_id: before.appos_id,
          appoint_type: AppointType.APPOINTED,
          appoint_kind: AppointKind.REAPPOINT,
          appoint_start: next.start,
          expire_due: next.expireDue,
          appoint_activ: true,
        },
      });
      const { comm: _c, pos: _p, ...beforeRow } = before;
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.UPDATE,
        table: TABLE,
        targetId: before.appoint_id,
        before: beforeRow,
        after: ended,
        note: `연임으로 임기만료 처리 (다음 건 ${created.appoint_id})`,
      });
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.CREATE,
        table: TABLE,
        targetId: created.appoint_id,
        after: { ...created, previous: before.appoint_id, reappoint_no: countSoFar + 1, warnings },
      });
    });
    refresh(before.comm_id);
    return ok(`연임 처리했습니다 (연임 ${countSoFar + 1}회).`);
  });
}

/** 위원회 내 직위 변경 (위원 → 위원장 등) — 이전 건은 변경일 전날 종료, 새 건은 남은 임기를 승계 */
export async function changeApposition(_prev: unknown, formData: FormData): Promise<ActionResult> {
  return userAction(async (actor) => {
    const parsed = ApposChangeSchema.safeParse(formToObject(formData));
    if (!parsed.success) return fromZodError(parsed.error);
    const input = parsed.data;

    const before = await loadAppoint(input.appoint_id);
    if (!before) return fail("위촉 건을 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: before.comm.mng_user_id }), NO_PERMISSION);
    const locked = inactiveCommLock(before.comm.comm_activ);
    if (locked) return fail(locked);
    if (!before.appoint_activ) return fail("해촉된 위촉 건은 바꿀 수 없습니다.");
    if (input.appos_id === before.appos_id) return fail("지금과 같은 직위입니다.", { appos_id: "다른 직위를 고르세요." });
    const appos = await prisma.tB_Ap_Position.findUnique({ where: { appos_id: input.appos_id } });
    if (!appos || !appos.appos_activ) return fail("사용할 수 없는 직위입니다.", { appos_id: "다시 고르세요." });

    const dates = positionChangeDates({
      start: before.appoint_start,
      expireDue: before.expire_due,
      changeDate: input.change_date,
    });
    if ("error" in dates) return fail(dates.error, { change_date: dates.error });

    await prisma.$transaction(async (tx) => {
      const ended = await tx.tB_Appoint.update({
        where: { appoint_id: before.appoint_id },
        data: { appoint_end: dates.prevEnd, end_reason: EndReason.POS_CHANGE, appoint_activ: false },
      });
      const created = await tx.tB_Appoint.create({
        data: {
          comm_id: before.comm_id,
          pos_id: before.pos_id,
          appos_id: appos.appos_id,
          appoint_type: before.appoint_type,
          appoint_kind: AppointKind.POS_CHANGE,
          appoint_start: dates.newStart,
          expire_due: dates.newExpireDue,
          appoint_activ: true,
        },
      });
      const { comm: _c, pos: _p, ...beforeRow } = before;
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.UPDATE,
        table: TABLE,
        targetId: before.appoint_id,
        before: beforeRow,
        after: ended,
        note: `위원회 내 직위 변경으로 종료 (다음 건 ${created.appoint_id})`,
      });
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.CREATE,
        table: TABLE,
        targetId: created.appoint_id,
        after: { ...created, previous: before.appoint_id },
      });
    });
    refresh(before.comm_id);
    return ok(`위원회 내 직위를 ${appos.appos_name}(으)로 바꿨습니다.`);
  });
}

/**
 * 소속직위 변경 — TB_Pos 행은 고치지 않고 이 위촉 건의 pos_id만 교체한다.
 * 다른 위원회 위촉 건은 영향을 받지 않는다. 옛 행을 아무도 가리키지 않으면 비활성화한다.
 */
export async function changeAffiliation(_prev: unknown, formData: FormData): Promise<ActionResult> {
  return userAction(async (actor) => {
    const parsed = PosChangeSchema.safeParse(formToObject(formData));
    if (!parsed.success) return fromZodError(parsed.error);
    const input = parsed.data;

    const before = await loadAppoint(input.appoint_id);
    if (!before) return fail("위촉 건을 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: before.comm.mng_user_id }), NO_PERMISSION);
    const locked = inactiveCommLock(before.comm.comm_activ);
    if (locked) return fail(locked);
    if (!before.appoint_activ) return fail("해촉된 위촉 건은 바꿀 수 없습니다.");
    if (input.pos_id === before.pos_id) return fail("지금과 같은 소속직위입니다.", { pos_id: "다른 소속직위를 고르세요." });

    const newPos = await prisma.tB_Pos.findUnique({ where: { pos_id: input.pos_id } });
    if (!newPos || newPos.person_id !== before.pos.person_id) {
      return fail("이 인물의 소속직위가 아닙니다.", { pos_id: "다시 고르세요." });
    }
    if (!newPos.pos_activ) return fail("비활성 소속직위입니다.", { pos_id: "다시 고르세요." });

    let deactivatedOld = false;
    await prisma.$transaction(async (tx) => {
      const after = await tx.tB_Appoint.update({
        where: { appoint_id: before.appoint_id },
        data: { pos_id: newPos.pos_id },
      });
      const { comm: _c, pos: _p, ...beforeRow } = before;
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.UPDATE,
        table: TABLE,
        targetId: before.appoint_id,
        before: beforeRow,
        after,
        note: `소속직위 변경: ${before.pos.org_name} ${before.pos.pos_name} → ${newPos.org_name} ${newPos.pos_name}`,
      });

      // 옛 소속직위 행을 가리키는 위촉 건(과거 이력 포함)이 남았는지
      const remaining = await tx.tB_Appoint.count({ where: { pos_id: before.pos_id } });
      if (shouldDeactivatePos(remaining) && before.pos.pos_activ) {
        const posAfter = await tx.tB_Pos.update({ where: { pos_id: before.pos_id }, data: { pos_activ: false } });
        await writeAudit(tx, {
          userId: actor.userId,
          action: AuditAction.DELETE,
          table: "TB_Pos",
          targetId: before.pos_id,
          before: before.pos,
          after: posAfter,
          note: "참조하는 위촉 건이 없어 비활성화",
        });
        deactivatedOld = true;
      }
    });
    refresh(before.comm_id);
    return ok(
      deactivatedOld
        ? "소속직위를 바꿨습니다. 더 이상 쓰이지 않는 이전 소속직위는 비활성화했습니다."
        : "소속직위를 바꿨습니다. 다른 위원회의 표시는 그대로입니다.",
    );
  });
}

/**
 * 삭제(잘못 입력) — 같은 위원회·같은 인물의 가장 최근 건만 행을 지운다.
 * 연임·직위변경 건이면 그 건을 만들며 끝냈던 바로 앞 건을 다시 재임 중으로 되돌린다.
 * 지운 뒤 아무도 쓰지 않는 소속직위, 위촉 건이 하나도 남지 않은 인물도 함께 지운다.
 * 실제로 위촉됐다가 그만둔 경우는 삭제가 아니라 해촉한다.
 */
export async function deleteAppoint(appointId: string): Promise<ActionResult> {
  return userAction(async (actor) => {
    const before = await prisma.tB_Appoint.findUnique({
      where: { appoint_id: appointId },
      include: { comm: true, pos: { include: { person: true } } },
    });
    if (!before) return fail("위촉 건을 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: before.comm.mng_user_id }), NO_PERMISSION);
    const locked = inactiveCommLock(before.comm.comm_activ);
    if (locked) return fail(locked);

    const personId = before.pos.person_id;
    const chain = await prisma.tB_Appoint.findMany({
      where: { comm_id: before.comm_id, pos: { person_id: personId } },
      select: { appoint_id: true, appoint_kind: true, appoint_start: true, appoint_activ: true, end_reason: true },
    });
    const plan = appointDeletePlan(
      chain.map((a) => ({
        appointId: a.appoint_id,
        kind: a.appoint_kind,
        start: a.appoint_start,
        active: a.appoint_activ,
        endReason: a.end_reason,
      })),
      appointId,
    );
    if ("error" in plan) return fail(plan.error);

    let cleaned = { deletePos: false, deletePerson: false };
    await prisma.$transaction(async (tx) => {
      await tx.tB_Appoint.delete({ where: { appoint_id: appointId } });
      const { comm: _c, pos: _p, ...beforeRow } = before;
      await writeAudit(tx, {
        userId: actor.userId,
        action: AuditAction.DELETE,
        table: TABLE,
        targetId: appointId,
        before: { ...beforeRow, person_id: personId },
        note: plan.restoreId ? `완전 삭제(잘못 입력), 앞 건 ${plan.restoreId}을 재임 중으로 되돌림` : "완전 삭제(잘못 입력)",
      });

      // 연임·직위변경 되돌리기: 앞 건을 다시 재임 중으로
      if (plan.restoreId) {
        const prev = await tx.tB_Appoint.findUniqueOrThrow({ where: { appoint_id: plan.restoreId } });
        const restored = await tx.tB_Appoint.update({
          where: { appoint_id: plan.restoreId },
          data: { appoint_end: null, end_reason: null, appoint_activ: true },
        });
        await writeAudit(tx, {
          userId: actor.userId,
          action: AuditAction.UPDATE,
          table: TABLE,
          targetId: plan.restoreId,
          before: prev,
          after: restored,
          note: `다음 건 ${appointId} 삭제로 재임 중으로 되돌림`,
        });
      }

      // 남은 참조가 없는 소속직위·인물 정리
      const [posRefs, personRefs] = await Promise.all([
        tx.tB_Appoint.count({ where: { pos_id: before.pos_id } }),
        tx.tB_Appoint.count({ where: { pos: { person_id: personId } } }),
      ]);
      cleaned = orphanCleanup({ posRefs, personRefs });
      if (cleaned.deletePerson) {
        const positions = await tx.tB_Pos.findMany({ where: { person_id: personId } });
        await tx.tB_Pos.deleteMany({ where: { person_id: personId } });
        await tx.tB_Person.delete({ where: { person_id: personId } });
        await writeAudit(tx, {
          userId: actor.userId,
          action: AuditAction.DELETE,
          table: "TB_Person",
          targetId: personId,
          before: { ...before.pos.person, positions },
          note: "완전 삭제(잘못 입력한 위촉 건과 함께, 남은 위촉 기록 없음)",
        });
      } else if (cleaned.deletePos) {
        await tx.tB_Pos.delete({ where: { pos_id: before.pos_id } });
        const { person: _person, ...posRow } = before.pos;
        await writeAudit(tx, {
          userId: actor.userId,
          action: AuditAction.DELETE,
          table: "TB_Pos",
          targetId: before.pos_id,
          before: posRow,
          note: "완전 삭제(잘못 입력한 위촉 건과 함께, 남은 위촉 기록 없음)",
        });
      }
    });
    refresh(before.comm_id);
    const name = before.pos.person.person_name;
    return ok(
      plan.restoreId
        ? `${name} 님의 잘못 입력한 건을 삭제하고, 바로 앞 건을 재임 중으로 되돌렸습니다.`
        : cleaned.deletePerson
          ? `${name} 님의 위촉 건을 삭제했습니다. 남은 위촉 기록이 없어 인물 정보도 함께 지웠습니다.`
          : `${name} 님의 위촉 건을 삭제했습니다.`,
    );
  });
}
