"use server";

/**
 * 위원 명부 엑셀 일괄 가져오기 — 미리보기(DB에 쓰지 않음), 확정(오류 아닌 행만 반영)
 * - 권한: 그 위원회의 담당자와 총괄만 (canEditComm). 비활성 위원회에는 가져올 수 없다
 * - 확정할 때 파일을 처음부터 다시 검사한다(화면의 미리보기 결과를 믿지 않음)
 */
import { revalidatePath } from "next/cache";
import { fail, ok, userAction, type ActionResult } from "@/lib/action-result";
import { prisma } from "@/lib/db";
import { applyRoster, checkRoster, MAX_FILE_BYTES, readRosterWorkbook } from "@/lib/import-roster";
import { assertPermission, canEditComm } from "@/lib/permissions";
import { inactiveCommLock } from "@/lib/rules/comm-rules";
import type { ImportResult } from "@/lib/rules/import-rules";

const NO_PERMISSION = "이 위원회의 위원을 관리할 권한이 없습니다.";

/** 화면으로 보낼 미리보기 (반영 계획·내부 코드 제외) */
export type PreviewRow = {
  rowNo: number;
  name: string;
  status: "OK" | "WARN" | "ERROR";
  errors: string[];
  warnings: string[];
  notes: string[];
};
export type Preview = { rows: PreviewRow[]; summary: ImportResult["summary"] };

/** 위원회 찾기 (권한 판정은 각 서버 동작 본문에서 한다) */
async function findComm(formData: FormData) {
  const commId = String(formData.get("comm_id") ?? "");
  return prisma.tB_Comm.findUnique({ where: { comm_id: commId } });
}

/** 위원회 상태·파일 확인 → 검사 결과 (권한 확인 뒤에 부른다) */
async function checkFile(
  comm: { comm_id: string; comm_activ: boolean },
  formData: FormData,
): Promise<{ result: ImportResult } | { error: string }> {
  const locked = inactiveCommLock(comm.comm_activ);
  if (locked) return { error: locked };
  const file = formData.get("file");
  if (!(file instanceof File) || file.size === 0) return { error: "엑셀 파일을 고르세요." };
  if (file.size > MAX_FILE_BYTES) return { error: "파일이 너무 큽니다(1MB 이하)." };
  if (!/\.xlsx$/i.test(file.name)) return { error: "xlsx 파일만 올릴 수 있습니다." };

  const read = await readRosterWorkbook(await file.arrayBuffer());
  if ("error" in read) return { error: read.error };
  const result = await checkRoster(comm.comm_id, read.rows);
  if (result.fileError) return { error: result.fileError };
  return { result };
}

const toPreview = (r: ImportResult): Preview => ({
  rows: r.rows.map(({ rowNo, name, status, errors, warnings, notes }) => ({ rowNo, name, status, errors, warnings, notes })),
  summary: r.summary,
});

/** 미리보기 — DB에 쓰지 않는다 */
export async function previewImport(_prev: unknown, formData: FormData): Promise<ActionResult<Preview>> {
  return userAction(async (actor) => {
    const comm = await findComm(formData);
    if (!comm) return fail("위원회를 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: comm.mng_user_id }), NO_PERMISSION);
    const c = await checkFile(comm, formData);
    if ("error" in c) return fail(c.error);
    const { summary } = c.result;
    return ok(`${summary.total}행 검사: 정상 ${summary.ok}, 경고 ${summary.warn}, 오류 ${summary.error}`, toPreview(c.result));
  });
}

/** 확정 — 다시 검사해서 오류가 아닌 행만 한 번에 반영한다 */
export async function confirmImport(_prev: unknown, formData: FormData): Promise<ActionResult<Preview>> {
  return userAction(async (actor) => {
    const comm = await findComm(formData);
    if (!comm) return fail("위원회를 찾을 수 없습니다.");
    assertPermission(canEditComm(actor, { mngUserId: comm.mng_user_id }), NO_PERMISSION);
    const c = await checkFile(comm, formData);
    if ("error" in c) return fail(c.error);
    const { result } = c;
    const commId = comm.comm_id;

    // 미리보기 뒤에 상황이 바뀌었으면(다른 사람이 위촉 등) 다시 확인하게 한다
    const expected = Number(formData.get("expected_count"));
    const applicable = result.rows.filter((r) => r.status !== "ERROR" && r.plan);
    if (applicable.length !== expected) {
      return fail("미리보기 뒤에 상황이 바뀌었습니다. 다시 미리보기를 하고 확인하세요.");
    }
    if (applicable.length === 0) return fail("반영할 행이 없습니다.");

    const count = await prisma.$transaction(
      (tx) =>
        applyRoster(tx, {
          userId: actor.userId,
          commId,
          rows: applicable.map((r) => ({ rowNo: r.rowNo, plan: r.plan!, warnings: r.warnings })),
        }),
      { timeout: 60_000 },
    );
    revalidatePath(`/committees/${commId}`);
    revalidatePath("/committees");
    revalidatePath("/");
    return ok(`${count}명을 위촉했습니다. 오류 ${result.summary.error}행은 반영하지 않았습니다.`, toPreview(result));
  });
}
