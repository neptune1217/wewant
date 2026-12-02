/**
 * 위원 명부 엑셀 일괄 가져오기 (서버 전용). 규칙은 `rules/import-rules.ts`.
 * 1) 엑셀 읽기 → 2) 검사에 필요한 DB 상황 모으기 → 3) 확정 시 반영(트랜잭션)
 * 권한 확인(canEditComm)은 서버 동작이 먼저 하고 나서 부른다.
 */
import "server-only";
import ExcelJS from "exceljs";
import type { Prisma } from "@/generated/prisma/client";
import { AuditAction } from "@/generated/prisma/enums";
import { writeAudit } from "@/lib/audit";
import { prisma } from "@/lib/db";
import { getDupSummaries } from "@/lib/duplicates";
import {
  cellText,
  IMPORT_COLUMNS,
  validateImport,
  type ColumnKey,
  type ImportPlan,
  type ImportResult,
  type RawCell,
  type RawRow,
} from "@/lib/rules/import-rules";

export const ROSTER_SHEET = "위원 명부";
export const MAX_FILE_BYTES = 1024 * 1024; // 1MB
const SOURCE = "엑셀 가져오기";

/** ExcelJS 셀 값 → 단순 값 (서식 있는 글자·수식 결과·하이퍼링크 등을 풀어 준다) */
function plainCell(v: ExcelJS.CellValue): RawCell {
  if (v === null || v === undefined) return null;
  if (v instanceof Date || typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "object") {
    if ("richText" in v) return v.richText.map((t) => t.text).join("");
    if ("result" in v) return plainCell(v.result as ExcelJS.CellValue);
    if ("text" in v) return String(v.text);
    if ("error" in v) return null;
  }
  return String(v);
}

/** 엑셀 파일 → 행 목록. 첫 줄 머리글로 칸을 찾는다(머리글 끝의 * 는 무시) */
export async function readRosterWorkbook(data: ArrayBuffer): Promise<{ rows: RawRow[] } | { error: string }> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(data);
  } catch {
    return { error: "엑셀(xlsx) 파일을 읽을 수 없습니다. 표준 양식으로 작성했는지 확인하세요." };
  }
  const ws = wb.getWorksheet(ROSTER_SHEET) ?? wb.worksheets[0];
  if (!ws) return { error: "시트가 없습니다." };

  const colOf = new Map<ColumnKey, number>();
  ws.getRow(1).eachCell((cell, col) => {
    const header = cellText(plainCell(cell.value)).replace(/\*$/, "").trim();
    const found = IMPORT_COLUMNS.find((c) => c.header === header);
    if (found) colOf.set(found.key, col);
  });
  const missing = IMPORT_COLUMNS.filter((c) => !colOf.has(c.key)).map((c) => c.header);
  if (missing.length) return { error: `머리글(첫 줄)에 없는 칸이 있습니다: ${missing.join(", ")}. 표준 양식을 내려받아 쓰세요.` };

  const rows: RawRow[] = [];
  for (let r = 2; r <= ws.rowCount; r++) {
    const row = ws.getRow(r);
    const cells = Object.fromEntries(
      IMPORT_COLUMNS.map((c) => [c.key, plainCell(row.getCell(colOf.get(c.key)!).value)]),
    ) as RawRow["cells"];
    rows.push({ rowNo: r, cells });
  }
  return { rows };
}

/** 위원회 정보 + DB 상황을 모아 파일을 검사한다 (DB에 쓰지 않음) */
export async function checkRoster(commId: string, rawRows: RawRow[]): Promise<ImportResult> {
  const comm = await prisma.tB_Comm.findUniqueOrThrow({
    where: { comm_id: commId },
    select: { term_mode: true, term_yr: true, member_cap: true, member_cap_min: true, _count: { select: { appoints: { where: { appoint_activ: true } } } } },
  });
  const names = [...new Set(rawRows.map((r) => cellText(r.cells.name)).filter(Boolean))];
  const [appos, persons] = await Promise.all([
    prisma.tB_Ap_Position.findMany({ where: { appos_activ: true }, select: { appos_id: true, appos_name: true } }),
    names.length
      ? prisma.tB_Person.findMany({
          where: { person_name: { in: names }, person_activ: true },
          select: {
            person_id: true,
            person_name: true,
            birth_date: true,
            person_gender: true,
            positions: { where: { pos_activ: true }, select: { pos_id: true, org_name: true, pos_name: true } },
          },
        })
      : Promise.resolve([]),
  ]);
  const personIds = persons.map((p) => p.person_id);
  const [inComm, dup] = await Promise.all([
    prisma.tB_Appoint.findMany({
      where: { comm_id: commId, appoint_activ: true, pos: { person_id: { in: personIds } } },
      select: { pos: { select: { person_id: true } } },
    }),
    getDupSummaries(personIds),
  ]);
  const activeIn = new Set(inComm.map((a) => a.pos.person_id));

  return validateImport(rawRows, {
    termMode: comm.term_mode,
    termYr: comm.term_yr,
    memberCap: comm.member_cap,
    memberCapMin: comm.member_cap_min,
    activeCount: comm._count.appoints,
    appos: new Map(appos.map((a) => [a.appos_name, a.appos_id])),
    persons: persons.map((p) => ({
      personId: p.person_id,
      name: p.person_name,
      birthDate: p.birth_date.toISOString().slice(0, 10),
      gender: p.person_gender,
      activeInComm: activeIn.has(p.person_id),
      appointedCount: dup.get(p.person_id)?.count ?? 0,
      positions: p.positions.map((s) => ({ posId: s.pos_id, orgName: s.org_name, posName: s.pos_name })),
    })),
  });
}

type Tx = Prisma.TransactionClient;

/** 오류가 아닌 행을 반영한다. 행마다 인물·소속직위·위촉 생성 이력을 남긴다 */
export async function applyRoster(
  tx: Tx,
  input: { userId: string; commId: string; rows: { rowNo: number; plan: ImportPlan; warnings: string[] }[] },
): Promise<number> {
  let created = 0;
  for (const { rowNo, plan, warnings } of input.rows) {
    const audit = (action: AuditAction, table: string, targetId: string, after: object, before?: object) =>
      writeAudit(tx, {
        userId: input.userId,
        action,
        table,
        targetId,
        before: before as Record<string, unknown> | undefined,
        after: { ...after, source: SOURCE, row_no: rowNo },
        note: SOURCE,
      });

    let personId = plan.personId;
    if (!personId) {
      const p = await tx.tB_Person.create({
        data: {
          person_name: plan.name,
          person_gender: plan.gender,
          birth_date: plan.birthDate,
          is_public: plan.isPublic,
        },
      });
      await audit(AuditAction.CREATE, "TB_Person", p.person_id, p);
      personId = p.person_id;
    }

    let posId = plan.posId;
    if (!posId) {
      const key = { person_id: personId, org_name: plan.orgName, pos_name: plan.posName };
      const existing = await tx.tB_Pos.findUnique({ where: { person_id_org_name_pos_name: key } });
      if (existing) {
        if (!existing.pos_activ) {
          const after = await tx.tB_Pos.update({ where: { pos_id: existing.pos_id }, data: { pos_activ: true } });
          await audit(AuditAction.UPDATE, "TB_Pos", existing.pos_id, after, existing);
        }
        posId = existing.pos_id;
      } else {
        const s = await tx.tB_Pos.create({ data: key });
        await audit(AuditAction.CREATE, "TB_Pos", s.pos_id, s);
        posId = s.pos_id;
      }
    }

    const a = await tx.tB_Appoint.create({
      data: {
        comm_id: input.commId,
        pos_id: posId,
        appos_id: plan.apposId,
        appoint_type: plan.type,
        appoint_kind: plan.kind,
        appoint_start: plan.start,
        expire_due: plan.expireDue,
        appoint_activ: true,
      },
    });
    await audit(AuditAction.CREATE, "TB_Appoint", a.appoint_id, { ...a, person_id: personId, warnings });
    created++;
  }
  return created;
}
