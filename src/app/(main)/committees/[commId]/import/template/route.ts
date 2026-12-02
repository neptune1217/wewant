/**
 * 위원 명부 표준 양식 내려받기 — GET /committees/[commId]/import/template
 * 그 위원회의 담당자와 총괄만. 첫 시트 "위원 명부"(머리글 + 선택 목록), 둘째 시트 "작성 안내".
 */
import ExcelJS from "exceljs";
import { prisma } from "@/lib/db";
import { ROSTER_SHEET } from "@/lib/import-roster";
import { canEditComm, requireUser } from "@/lib/permissions";
import { formatCapacity } from "@/lib/rules/comm-rules";
import { IMPORT_COLUMNS, MAX_IMPORT_ROWS } from "@/lib/rules/import-rules";

const LISTS: Partial<Record<(typeof IMPORT_COLUMNS)[number]["key"], string[]>> = {
  gender: ["남", "여"],
  isPublic: ["예", "아니오"],
  type: ["당연직", "위촉직"],
  kind: ["신규", "보궐"],
};

export async function GET(_request: Request, { params }: RouteContext<"/committees/[commId]/import/template">) {
  const user = await requireUser();
  const { commId } = await params;
  const comm = await prisma.tB_Comm.findUnique({ where: { comm_id: commId } });
  if (!comm || !canEditComm(user, { mngUserId: comm.mng_user_id })) {
    return new Response("이 위원회의 위원을 관리할 권한이 없습니다.", { status: 403 });
  }
  const appos = await prisma.tB_Ap_Position.findMany({ where: { appos_activ: true }, orderBy: { appos_id: "asc" } });

  const wb = new ExcelJS.Workbook();
  wb.creator = "춘천시 위원회·위원 통합관리";
  const ws = wb.addWorksheet(ROSTER_SHEET, { views: [{ state: "frozen", ySplit: 1 }] });
  ws.columns = IMPORT_COLUMNS.map((c) => ({
    header: c.required ? `${c.header}*` : c.header,
    key: c.key,
    width: c.key === "org" ? 24 : c.key === "appos" || c.key === "expire" ? 14 : 12,
  }));
  ws.getRow(1).font = { bold: true };

  // 선택 목록과 날짜 서식 (2행부터 최대 행 수까지)
  const last = MAX_IMPORT_ROWS + 1;
  IMPORT_COLUMNS.forEach((c, i) => {
    const list = c.key === "appos" ? appos.map((a) => a.appos_name) : LISTS[c.key];
    for (let r = 2; r <= last; r++) {
      const cell = ws.getCell(r, i + 1);
      if (list) {
        cell.dataValidation = {
          type: "list",
          allowBlank: !c.required,
          formulae: [`"${list.join(",")}"`],
          showErrorMessage: true,
          errorTitle: c.header,
          error: `${list.join(" / ")} 중에서 고르세요.`,
        };
      }
      if (c.key === "birth" || c.key === "start" || c.key === "expire") cell.numFmt = "yyyy-mm-dd";
    }
  });

  const guide = wb.addWorksheet("작성 안내");
  guide.columns = [
    { header: "칸", key: "k", width: 16 },
    { header: "필수", key: "r", width: 6 },
    { header: "적는 방법", key: "v", width: 70 },
  ];
  guide.getRow(1).font = { bold: true };
  for (const c of IMPORT_COLUMNS) guide.addRow({ k: c.header, r: c.required ? "예" : "", v: c.hint });
  guide.addRow({});
  guide.addRow({ k: "위원회", v: `${comm.comm_name} (${comm.comm_id})` });
  guide.addRow({
    k: "임기",
    v:
      comm.term_mode === "FIXED"
        ? `${comm.term_yr}년 — 만료 예정일을 비우면 위촉일 + ${comm.term_yr}년 − 1일`
        : comm.term_mode === "NONE"
          ? "임기 없음(무기한) — 만료 예정일 없이 해촉할 때까지 재임합니다. 만료 예정일은 적은 경우에만 씁니다"
          : "회의별 위촉 — 위촉직은 이 파일로 올릴 수 없습니다(위원 명부에서 회의를 골라 위촉). 당연직만 올리세요",
  });
  guide.addRow({
    k: "정원",
    v: `${formatCapacity(comm.member_cap_min, comm.member_cap)} (${comm.member_cap_min === null ? "" : "최대 "}정원을 넘어도 반영되며 경고만 표시)`,
  });
  guide.addRow({ k: "위원회 내 직위", v: appos.map((a) => a.appos_name).join(", ") });
  guide.addRow({});
  guide.addRow({ k: "주의", v: `재임 중인 위원만 올립니다. 연임 이력은 화면에서 처리하세요. 한 번에 ${MAX_IMPORT_ROWS}행까지.` });
  guide.addRow({ k: "", v: "성명·생년월일이 같은 기존 인물이 있으면 그 인물로 연결합니다(성별이 다르면 오류)." });
  guide.addRow({ k: "", v: "실제 개인정보가 아닌지 확인하세요(프로토타입은 가상 데이터만 사용)." });

  const buffer = await wb.xlsx.writeBuffer();
  const filename = `위원명부_양식_${comm.comm_name}.xlsx`;
  return new Response(buffer, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="roster-template.xlsx"; filename*=UTF-8''${encodeURIComponent(filename)}`,
      "Cache-Control": "no-store",
    },
  });
}
