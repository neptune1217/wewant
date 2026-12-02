import { describe, expect, it } from "vitest";
import {
  cellDate,
  eulReul,
  IMPORT_COLUMNS,
  MAX_IMPORT_ROWS,
  parseImportRow,
  validateImport,
  type ImportContext,
  type RawRow,
} from "./import-rules";
import { formatDate, parseDate } from "./term";

const d = parseDate;

/** 정상 행 기본값 (가상 데이터) */
const raw = (rowNo: number, p: Partial<RawRow["cells"]> = {}): RawRow => ({
  rowNo,
  cells: {
    name: "가상일",
    gender: "남",
    birth: "1970-01-01",
    isPublic: "아니오",
    org: "가상대학교",
    pos: "교수",
    appos: "위원",
    type: "위촉직",
    kind: "",
    start: "2026-12-01",
    expire: "",
    ...p,
  },
});

const ctx = (p: Partial<ImportContext> = {}): ImportContext => ({
  termYr: 2,
  memberCap: 10,
  activeCount: 0,
  appos: new Map([
    ["위원장", "s00001"],
    ["위원", "s00003"],
  ]),
  persons: [],
  ...p,
});

describe("양식 칸", () => {
  it("11칸, 첫 칸은 성명", () => {
    expect(IMPORT_COLUMNS).toHaveLength(11);
    expect(IMPORT_COLUMNS[0]).toMatchObject({ key: "name", header: "성명", required: true });
  });
});

describe("조사 을/를", () => {
  it("받침에 따라", () => {
    expect(["성명", "직위", "공무원 여부", "위촉유형", "위원회 내 직위"].map(eulReul)).toEqual(["을", "를", "를", "을", "를"]);
  });
});

describe("셀 날짜 읽기", () => {
  it("문자열 여러 형식", () => {
    for (const v of ["2026-12-01", "2026.12.01", "2026/12/1", "20261201", " 2026-12-01 "]) {
      expect(formatDate(cellDate(v)!)).toBe("2026-12-01");
    }
  });
  it("엑셀 날짜(Date)와 일련번호(숫자)", () => {
    expect(formatDate(cellDate(new Date(Date.UTC(2026, 11, 1)))!)).toBe("2026-12-01");
    expect(formatDate(cellDate(46357)!)).toBe("2026-12-01");
  });
  it("빈 칸은 null, 틀린 값은 오류", () => {
    expect(cellDate("")).toBeNull();
    expect(cellDate(null)).toBeNull();
    expect(() => cellDate("2026-02-30")).toThrow();
    expect(() => cellDate("내일")).toThrow();
  });
});

describe("행 읽기 (칸별 검사)", () => {
  it("정상 행", () => {
    const r = parseImportRow(raw(2));
    expect("row" in r && r.row).toMatchObject({
      name: "가상일",
      gender: "MALE",
      isPublic: false,
      type: "APPOINTED",
      kind: "NEW",
      expireManual: null,
    });
  });
  it("필수 칸이 비면 칸 이름과 함께 오류 (여러 개 한꺼번에)", () => {
    const r = parseImportRow(raw(3, { name: "", start: "" }));
    expect("errors" in r && r.errors).toEqual(expect.arrayContaining(["성명을 입력하세요.", "위촉일을 입력하세요."]));
  });
  it("허용되지 않는 값", () => {
    const r = parseImportRow(raw(4, { gender: "M", isPublic: "Y", type: "위촉", kind: "연임" }));
    const errs = "errors" in r ? r.errors : [];
    expect(errs.join(" ")).toMatch(/성별/);
    expect(errs.join(" ")).toMatch(/공무원 여부/);
    expect(errs.join(" ")).toMatch(/위촉유형/);
    expect(errs.join(" ")).toMatch(/위촉 구분.*신규.*보궐/);
  });
  it("틀린 날짜", () => {
    const r = parseImportRow(raw(5, { birth: "1970-13-01" }));
    expect("errors" in r && r.errors.join(" ")).toMatch(/생년월일/);
  });
  it("30자 넘는 성명", () => {
    const r = parseImportRow(raw(6, { name: "가".repeat(31) }));
    expect("errors" in r && r.errors.join(" ")).toMatch(/30자/);
  });
});

describe("행 검사 (DB 상황·파일 안 다른 행과 함께)", () => {
  it("정상 → 새 인물 등록, 만료 예정일 자동 계산", () => {
    const { rows } = validateImport([raw(2)], ctx());
    expect(rows[0].status).toBe("OK");
    expect(rows[0].notes).toContain("새 인물 등록");
    expect(rows[0].plan && formatDate(rows[0].plan.expireDue!)).toBe("2028-11-30");
  });

  it("기존 인물(성명+생년월일)로 연결, 같은 소속직위면 그 행을 쓴다", () => {
    const persons = [
      {
        personId: "p00001",
        name: "가상일",
        birthDate: "1970-01-01",
        gender: "MALE" as const,
        activeInComm: false,
        appointedCount: 1,
        positions: [{ posId: "a00001", orgName: "가상대학교", posName: "교수" }],
      },
    ];
    const { rows } = validateImport([raw(2)], ctx({ persons }));
    expect(rows[0].status).toBe("OK");
    expect(rows[0].plan).toMatchObject({ personId: "p00001", posId: "a00001" });
    expect(rows[0].notes.join(" ")).toMatch(/기존 인물 사용/);
    expect(rows[0].notes.join(" ")).toMatch(/기존 소속직위 사용/);
  });

  it("기존 인물이지만 다른 소속직위면 소속직위 추가", () => {
    const persons = [
      { personId: "p1", name: "가상일", birthDate: "1970-01-01", gender: "MALE" as const, activeInComm: false, appointedCount: 0, positions: [] },
    ];
    const { rows } = validateImport([raw(2)], ctx({ persons }));
    expect(rows[0].plan).toMatchObject({ personId: "p1", posId: null });
    expect(rows[0].notes).toContain("소속직위 추가");
  });

  it("같은 성명·생년월일인데 성별이 다르면 오류", () => {
    const persons = [
      { personId: "p1", name: "가상일", birthDate: "1970-01-01", gender: "FEMALE" as const, activeInComm: false, appointedCount: 0, positions: [] },
    ];
    const { rows } = validateImport([raw(2)], ctx({ persons }));
    expect(rows[0].status).toBe("ERROR");
    expect(rows[0].errors.join(" ")).toMatch(/성별/);
  });

  it("이미 이 위원회에 재임 중이면 오류", () => {
    const persons = [
      { personId: "p1", name: "가상일", birthDate: "1970-01-01", gender: "MALE" as const, activeInComm: true, appointedCount: 1, positions: [] },
    ];
    expect(validateImport([raw(2)], ctx({ persons })).rows[0].errors.join(" ")).toMatch(/이미 이 위원회에 재임 중/);
  });

  it("같은 성명·생년월일 인물이 DB에 여럿이면 오류(어느 사람인지 모름)", () => {
    const p = { name: "가상일", birthDate: "1970-01-01", gender: "MALE" as const, activeInComm: false, appointedCount: 0, positions: [] };
    const { rows } = validateImport([raw(2)], ctx({ persons: [{ ...p, personId: "p1" }, { ...p, personId: "p2" }] }));
    expect(rows[0].errors.join(" ")).toMatch(/여러 명/);
  });

  it("같은 파일 안에 같은 사람이 두 번이면 두 번째 행은 오류", () => {
    const { rows } = validateImport([raw(2), raw(3)], ctx());
    expect(rows[0].status).toBe("OK");
    expect(rows[1].status).toBe("ERROR");
    expect(rows[1].errors.join(" ")).toMatch(/2행/);
  });

  it("없는 위원회 내 직위면 오류", () => {
    expect(validateImport([raw(2, { appos: "고문" })], ctx()).rows[0].errors.join(" ")).toMatch(/고문/);
  });

  it("보궐 위촉직은 만료 예정일을 직접 입력해야 한다", () => {
    const { rows } = validateImport([raw(2, { kind: "보궐" })], ctx());
    expect(rows[0].errors.join(" ")).toMatch(/보궐/);
    const ok = validateImport([raw(2, { kind: "보궐", expire: "2027-06-30" })], ctx()).rows[0];
    expect(ok.status).toBe("OK");
    expect(formatDate(ok.plan!.expireDue!)).toBe("2027-06-30");
  });

  it("만료 예정일이 위촉일보다 이르면 오류", () => {
    expect(validateImport([raw(2, { expire: "2026-11-30" })], ctx()).rows[0].status).toBe("ERROR");
  });

  it("당연직은 만료 예정일 없음 (적어도 무시하고 안내)", () => {
    const r = validateImport([raw(2, { type: "당연직", expire: "2027-01-01" })], ctx()).rows[0];
    expect(r.status).toBe("OK");
    expect(r.plan!.expireDue).toBeNull();
    expect(r.notes.join(" ")).toMatch(/당연직/);
  });

  it("정원 초과는 경고 (앞 행까지 더해서 판단, 오류 행은 세지 않음)", () => {
    const rows = validateImport(
      [raw(2, { name: "가상일" }), raw(3, { name: "가상이", gender: "X" }), raw(4, { name: "가상삼" })],
      ctx({ memberCap: 2, activeCount: 1 }),
    ).rows;
    expect(rows.map((r) => r.status)).toEqual(["OK", "ERROR", "WARN"]);
    expect(rows[2].warnings.join(" ")).toMatch(/정원 2명/);
  });

  it("위촉직 4개째가 되면 중복위촉 경고, 당연직이면 경고 없음", () => {
    const p = { personId: "p1", name: "가상일", birthDate: "1970-01-01", gender: "MALE" as const, activeInComm: false, appointedCount: 3, positions: [] };
    expect(validateImport([raw(2)], ctx({ persons: [p] })).rows[0].warnings.join(" ")).toMatch(/4개/);
    expect(validateImport([raw(2, { type: "당연직" })], ctx({ persons: [p] })).rows[0].status).toBe("OK");
  });

  it("완전히 빈 행은 건너뛴다", () => {
    const empty = raw(3, Object.fromEntries(IMPORT_COLUMNS.map((c) => [c.key, ""])));
    expect(validateImport([raw(2), empty], ctx()).rows).toHaveLength(1);
  });

  it(`${MAX_IMPORT_ROWS}행을 넘으면 파일 전체 오류`, () => {
    const many = Array.from({ length: MAX_IMPORT_ROWS + 1 }, (_, i) => raw(i + 2, { name: `가상${i}` }));
    const r = validateImport(many, ctx({ memberCap: 1000 }));
    expect(r.fileError).toMatch(/500행/);
    expect(r.rows).toHaveLength(0);
  });

  it("건수 요약", () => {
    const r = validateImport([raw(2), raw(3, { gender: "X", name: "가상이" })], ctx());
    expect(r.summary).toEqual({ total: 2, ok: 1, warn: 0, error: 1 });
  });

  it("생년월일이 Date(엑셀 날짜)여도 기존 인물과 맞춘다", () => {
    const p = { personId: "p1", name: "가상일", birthDate: "1970-01-01", gender: "MALE" as const, activeInComm: false, appointedCount: 0, positions: [] };
    const r = validateImport([raw(2, { birth: new Date(Date.UTC(1970, 0, 1)) })], ctx({ persons: [p] })).rows[0];
    expect(r.plan?.personId).toBe("p1");
  });

  it("시작일 예시 확인: 2026-12-01 위촉, 2년 → 2028-11-30", () => {
    expect(formatDate(validateImport([raw(2)], ctx()).rows[0].plan!.start)).toBe(formatDate(d("2026-12-01")));
  });
});

describe("임기 방식별 일괄 등록", () => {
  it("임기 없음(당연직만) 위원회: 당연직은 정상, 위촉직은 경고(만료 예정일은 계산하지 않음)", () => {
    const c = ctx({ termMode: "NONE", termYr: null });
    expect(validateImport([raw(2, { type: "당연직" })], c).rows[0].status).toBe("OK");
    const r = validateImport([raw(2)], c).rows[0];
    expect(r.status).toBe("WARN");
    expect(r.warnings.join(" ")).toMatch(/당연직만/);
    expect(r.plan!.expireDue).toBeNull();
  });

  it("회의별 위촉 위원회: 위촉직은 파일로 등록할 수 없다(화면에서 회의를 골라 위촉), 당연직은 된다", () => {
    const c = ctx({ termMode: "PER_MEETING", termYr: null });
    const r = validateImport([raw(2)], c).rows[0];
    expect(r.status).toBe("ERROR");
    expect(r.errors.join(" ")).toMatch(/회의/);
    expect(validateImport([raw(2, { type: "당연직" })], c).rows[0].status).toBe("OK");
  });
});
