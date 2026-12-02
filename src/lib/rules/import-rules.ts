/**
 * 위원 명부 엑셀 일괄 가져오기 규칙 (순수 함수, DB·ExcelJS와 무관)
 *
 * 한 위원회의 재임 중 위원만 올린다. 행마다 오류(반영 안 함) / 경고(반영함) / 안내를 정한다.
 * - 성명+생년월일이 같은 기존 인물이 있으면 그 인물로 연결 (성별이 다르면 오류)
 * - 정원 초과·중복위촉 4개 이상은 경고만 (화면 위촉과 같은 규칙)
 * - 위촉 구분은 신규·보궐만 (연임은 이전 임기 기록이 있어야 하므로 화면에서 처리)
 */
import { capacityWarning } from "./appoint-rules";
import { newAppointDupWarning } from "./duplicate-rules";
import { formatDate, parseDate } from "./term";
import { resolveExpireDueByMode, termModeWarning, type TermMode } from "./term-mode-rules";

export const MAX_IMPORT_ROWS = 500;

export const IMPORT_COLUMNS = [
  { key: "name", header: "성명", required: true, hint: "30자 이하" },
  { key: "gender", header: "성별", required: true, hint: "남 / 여" },
  { key: "birth", header: "생년월일", required: true, hint: "2026-01-31 형식 또는 엑셀 날짜" },
  { key: "isPublic", header: "공무원 여부", required: true, hint: "예 / 아니오 (현직 춘천시 공무원)" },
  { key: "org", header: "소속기관", required: true, hint: "100자 이하. 예) 강원대학교" },
  { key: "pos", header: "직위", required: true, hint: "100자 이하. 예) 교수" },
  { key: "appos", header: "위원회 내 직위", required: true, hint: "등록된 직위명 (안내 시트 참고)" },
  { key: "type", header: "위촉유형", required: true, hint: "당연직 / 위촉직" },
  { key: "kind", header: "위촉 구분", required: false, hint: "신규 / 보궐 (비우면 신규)" },
  { key: "start", header: "위촉일", required: true, hint: "날짜" },
  { key: "expire", header: "만료 예정일", required: false, hint: "비우면 위촉일 + 임기 − 1일. 보궐은 필수, 당연직은 비움" },
] as const;

export type ColumnKey = (typeof IMPORT_COLUMNS)[number]["key"];
export type RawCell = string | number | boolean | Date | null | undefined;
export type RawRow = { rowNo: number; cells: Record<ColumnKey, RawCell> };

export type ParsedRow = {
  name: string;
  gender: "MALE" | "FEMALE";
  birthDate: Date;
  isPublic: boolean;
  orgName: string;
  posName: string;
  apposName: string;
  type: "EX_OFFICIO" | "APPOINTED";
  kind: "NEW" | "BY_ELECT";
  start: Date;
  expireManual: Date | null;
};

/** 셀 → 앞뒤 공백 없는 글자 (빈 칸은 "") */
export function cellText(v: RawCell): string {
  if (v === null || v === undefined) return "";
  if (v instanceof Date) return formatDate(v);
  return String(v).trim();
}

const EXCEL_EPOCH = Date.UTC(1899, 11, 30);

/**
 * 셀 → 시간 없는 날짜(UTC 자정). 빈 칸은 null, 틀리면 오류.
 * 받는 형식: 엑셀 날짜(Date), 엑셀 일련번호(숫자), "2026-12-01" "2026.12.01" "2026/12/1" "20261201"
 */
export function cellDate(v: RawCell): Date | null {
  if (v === null || v === undefined || v === "") return null;
  if (v instanceof Date) {
    if (Number.isNaN(v.getTime())) throw new Error("날짜가 아닙니다.");
    return new Date(Date.UTC(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()));
  }
  if (typeof v === "number") {
    if (!Number.isInteger(v) || v < 1 || v > 100000) throw new Error("날짜가 아닙니다.");
    return new Date(EXCEL_EPOCH + v * 86_400_000);
  }
  const s = String(v).trim();
  if (!s) return null;
  let m = /^(\d{4})[-./](\d{1,2})[-./](\d{1,2})$/.exec(s);
  if (!m) m = /^(\d{4})(\d{2})(\d{2})$/.exec(s);
  if (!m) throw new Error("날짜가 아닙니다.");
  return parseDate(`${m[1]}-${m[2].padStart(2, "0")}-${m[3].padStart(2, "0")}`);
}

/** 받침이 있으면 "을", 없으면 "를" */
export function eulReul(word: string): "을" | "를" {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  if (code < 0 || code > 11171) return "를";
  return code % 28 === 0 ? "를" : "을";
}

function pick<T extends string>(text: string, map: Record<string, T>): T | undefined {
  return map[text];
}

/** 한 행의 칸별 검사 (DB와 무관) */
export function parseImportRow(raw: RawRow): { row: ParsedRow } | { errors: string[] } {
  const c = raw.cells;
  const errors: string[] = [];
  const t = Object.fromEntries(IMPORT_COLUMNS.map((col) => [col.key, cellText(c[col.key])])) as Record<ColumnKey, string>;

  for (const col of IMPORT_COLUMNS) {
    if (col.required && !t[col.key]) errors.push(`${col.header}${eulReul(col.header)} 입력하세요.`);
  }
  if (t.name.length > 30) errors.push("성명은 30자 이하입니다.");
  if (t.org.length > 100) errors.push("소속기관은 100자 이하입니다.");
  if (t.pos.length > 100) errors.push("직위는 100자 이하입니다.");

  const gender = pick(t.gender, { 남: "MALE", 여: "FEMALE" } as const);
  if (t.gender && !gender) errors.push(`성별은 "남" 또는 "여"로 적으세요. (지금: ${t.gender})`);
  const isPublic = pick(t.isPublic, { 예: "Y", 아니오: "N" } as const);
  if (t.isPublic && !isPublic) errors.push(`공무원 여부는 "예" 또는 "아니오"로 적으세요. (지금: ${t.isPublic})`);
  const type = pick(t.type, { 당연직: "EX_OFFICIO", 위촉직: "APPOINTED" } as const);
  if (t.type && !type) errors.push(`위촉유형은 "당연직" 또는 "위촉직"으로 적으세요. (지금: ${t.type})`);
  const kind = t.kind ? pick(t.kind, { 신규: "NEW", 보궐: "BY_ELECT" } as const) : "NEW";
  if (!kind) errors.push(`위촉 구분은 "신규" 또는 "보궐"만 됩니다. (지금: ${t.kind})`);

  const date = (key: ColumnKey, label: string): Date | null => {
    try {
      return cellDate(c[key]);
    } catch {
      errors.push(`${label}이(가) 올바른 날짜가 아닙니다. (지금: ${t[key]})`);
      return null;
    }
  };
  const birthDate = date("birth", "생년월일");
  const start = date("start", "위촉일");
  const expireManual = date("expire", "만료 예정일");

  if (errors.length || !gender || !isPublic || !type || !kind || !birthDate || !start) {
    return { errors: errors.length ? errors : ["입력값을 확인하세요."] };
  }
  return {
    row: {
      name: t.name,
      gender,
      birthDate,
      isPublic: isPublic === "Y",
      orgName: t.org,
      posName: t.pos,
      apposName: t.appos,
      type,
      kind,
      start,
      expireManual,
    },
  };
}

/** 검사에 필요한 DB 상황 */
export type ImportContext = {
  /** 위원회 임기 방식 (생략하면 고정 임기) */
  termMode?: TermMode;
  /** 고정 임기일 때 임기년수 (그 밖에는 null) */
  termYr: number | null;
  /** 정원(범위 정원이면 최대 정원) */
  memberCap: number;
  /** 범위 정원의 최소 정원 (고정 정원이면 생략·null) */
  memberCapMin?: number | null;
  /** 지금 이 위원회의 재임 중 위원 수 */
  activeCount: number;
  /** 활성 위원회 내 직위명 → appos_id */
  appos: Map<string, string>;
  /** 파일에 나온 성명들과 같은 이름의 활성 인물 */
  persons: {
    personId: string;
    name: string;
    birthDate: string;
    gender: "MALE" | "FEMALE";
    /** 이 위원회에 이미 재임 중 */
    activeInComm: boolean;
    /** 지금 위촉직 건수 (중복위촉) */
    appointedCount: number;
    positions: { posId: string; orgName: string; posName: string }[];
  }[];
};

/** 반영 계획 (오류가 없는 행만) */
export type ImportPlan = ParsedRow & {
  /** null = 새 인물 */
  personId: string | null;
  /** null = 소속직위 새로 추가 */
  posId: string | null;
  apposId: string;
  expireDue: Date | null;
};

export type ImportRowResult = {
  rowNo: number;
  name: string;
  status: "OK" | "WARN" | "ERROR";
  errors: string[];
  warnings: string[];
  notes: string[];
  plan?: ImportPlan;
};

export type ImportResult = {
  fileError?: string;
  rows: ImportRowResult[];
  summary: { total: number; ok: number; warn: number; error: number };
};

const isEmptyRow = (r: RawRow) => IMPORT_COLUMNS.every((col) => cellText(r.cells[col.key]) === "");

/** 파일 전체 검사. 정원 초과는 앞 행(오류 아닌 행)까지 더해서 판단한다 */
export function validateImport(rawRows: RawRow[], ctx: ImportContext): ImportResult {
  const rowsIn = rawRows.filter((r) => !isEmptyRow(r));
  if (rowsIn.length > MAX_IMPORT_ROWS) {
    return {
      fileError: `한 번에 ${MAX_IMPORT_ROWS}행까지 올릴 수 있습니다. (지금 ${rowsIn.length}행)`,
      rows: [],
      summary: { total: 0, ok: 0, warn: 0, error: 0 },
    };
  }

  const seen = new Map<string, number>(); // 성명|생년월일 → 처음 나온 행 번호
  let accepted = 0;
  const rows = rowsIn.map<ImportRowResult>((raw) => {
    const name = cellText(raw.cells.name);
    const parsed = parseImportRow(raw);
    if ("errors" in parsed) return { rowNo: raw.rowNo, name, status: "ERROR", errors: parsed.errors, warnings: [], notes: [] };
    const r = parsed.row;
    const errors: string[] = [];
    const warnings: string[] = [];
    const notes: string[] = [];

    const key = `${r.name}|${formatDate(r.birthDate)}`;
    const first = seen.get(key);
    if (first !== undefined) errors.push(`같은 파일 ${first}행과 같은 사람(성명·생년월일)입니다.`);
    else seen.set(key, raw.rowNo);

    const matches = ctx.persons.filter((p) => p.name === r.name && p.birthDate === formatDate(r.birthDate));
    const person = matches.length === 1 ? matches[0] : undefined;
    if (matches.length > 1) errors.push("같은 성명·생년월일 인물이 이미 여러 명 있어 누구인지 정할 수 없습니다. 화면에서 위촉하세요.");
    if (person && person.gender !== r.gender) {
      errors.push(`같은 성명·생년월일의 기존 인물(${person.personId})과 성별이 다릅니다.`);
    }
    if (person?.activeInComm) errors.push("이미 이 위원회에 재임 중입니다.");

    const apposId = ctx.appos.get(r.apposName);
    if (!apposId) errors.push(`위원회 내 직위 "${r.apposName}"이(가) 등록된 직위명에 없습니다.`);

    if (r.type === "APPOINTED" && r.kind === "BY_ELECT" && !r.expireManual) {
      errors.push("보궐 위촉은 만료 예정일(전임자의 남은 임기)을 직접 입력하세요.");
    }
    const termMode = ctx.termMode ?? "FIXED";
    // 회의별 위촉 위원회의 위촉직은 어느 회의 때문인지 파일로는 알 수 없다 → 화면에서 회의를 골라 위촉
    if (termMode === "PER_MEETING" && r.type === "APPOINTED") {
      errors.push("회의별 위촉 위원회의 위촉직은 파일로 등록할 수 없습니다. 위원 명부에서 회의를 골라 위촉하세요.");
    }
    const expire = resolveExpireDueByMode({
      mode: termMode,
      appointType: r.type,
      start: r.start,
      termYr: ctx.termYr,
      manual: r.expireManual,
    });
    if ("error" in expire) errors.push(expire.error);
    if (r.type === "EX_OFFICIO" && r.expireManual) notes.push("당연직은 만료 예정일이 없어 입력값을 쓰지 않습니다.");

    if (errors.length || !apposId || "error" in expire) {
      return { rowNo: raw.rowNo, name: r.name, status: "ERROR", errors, warnings, notes };
    }

    const cap = capacityWarning(ctx.activeCount + accepted, ctx.memberCap, ctx.memberCapMin ?? null);
    if (cap) warnings.push(cap);
    const modeWarn = termModeWarning(termMode, r.type);
    if (modeWarn) warnings.push(modeWarn);
    const dup = newAppointDupWarning(person?.appointedCount ?? 0, r.type);
    if (dup) warnings.push(dup);
    accepted++;

    const pos = person?.positions.find((p) => p.orgName === r.orgName && p.posName === r.posName);
    notes.unshift(person ? `기존 인물 사용 (${person.personId})` : "새 인물 등록");
    notes.splice(1, 0, pos ? `기존 소속직위 사용 (${pos.posId})` : "소속직위 추가");

    return {
      rowNo: raw.rowNo,
      name: r.name,
      status: warnings.length ? "WARN" : "OK",
      errors,
      warnings,
      notes,
      plan: { ...r, personId: person?.personId ?? null, posId: pos?.posId ?? null, apposId, expireDue: expire.expireDue },
    };
  });

  return {
    rows,
    summary: {
      total: rows.length,
      ok: rows.filter((r) => r.status === "OK").length,
      warn: rows.filter((r) => r.status === "WARN").length,
      error: rows.filter((r) => r.status === "ERROR").length,
    },
  };
}
