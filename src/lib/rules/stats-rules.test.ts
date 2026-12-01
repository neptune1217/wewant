import { describe, expect, it } from "vitest";
import type { DupAppoint } from "./duplicate-rules";
import {
  AGE_BANDS,
  ageBand,
  aggregateStats,
  ageOn,
  breakdownUnits,
  countByUnit,
  lowMeetingComms,
  meetingYears,
  multiAppointedPersons,
  OFFICE_UNIT,
  parseStatsDept,
  scopeDeptIds,
  type StatsDept,
  type StatsMember,
} from "./stats-rules";
import { parseDate } from "./term";

const d = parseDate;

describe("만 나이", () => {
  it("생일 전날은 아직, 생일 당일부터 한 살 더", () => {
    expect(ageOn(d("1970-11-14"), d("2026-11-13"))).toBe(55);
    expect(ageOn(d("1970-11-13"), d("2026-11-13"))).toBe(56);
  });
  it("연초·연말", () => {
    expect(ageOn(d("1990-01-01"), d("2026-12-31"))).toBe(36);
    expect(ageOn(d("1990-12-31"), d("2026-01-01"))).toBe(35);
  });
  it("2월 29일생: 평년에는 2월 28일까지 아직, 3월 1일부터 한 살 더", () => {
    expect(ageOn(d("2000-02-29"), d("2026-02-28"))).toBe(25);
    expect(ageOn(d("2000-02-29"), d("2026-03-01"))).toBe(26);
    expect(ageOn(d("2000-02-29"), d("2028-02-29"))).toBe(28);
  });
});

describe("연령대", () => {
  it("경계값", () => {
    expect(ageBand(19)).toBe("A20"); // 20세 미만(드묾)도 20대에 넣는다
    expect(ageBand(20)).toBe("A20");
    expect(ageBand(29)).toBe("A20");
    expect(ageBand(30)).toBe("A30");
    expect(ageBand(39)).toBe("A30");
    expect(ageBand(40)).toBe("A40");
    expect(ageBand(59)).toBe("A50");
    expect(ageBand(69)).toBe("A60");
    expect(ageBand(70)).toBe("A70");
    expect(ageBand(95)).toBe("A70");
  });
  it("6개 구간 순서", () => {
    expect(AGE_BANDS.map((b) => b.label)).toEqual(["20대", "30대", "40대", "50대", "60대", "70대 이상"]);
  });
});

const depts: StatsDept[] = [
  { deptId: "g1", parentId: null, type: "GUKSO" },
  { deptId: "b1", parentId: "g1", type: "BUSEO" },
  { deptId: "b2", parentId: "g1", type: "BUSEO" },
  { deptId: "g2", parentId: null, type: "GUKSO" },
  { deptId: "b3", parentId: "g2", type: "BUSEO" },
  { deptId: "s1", parentId: null, type: "BUSEO" }, // 사업소
];

describe("범위", () => {
  it("전체는 null (거르지 않음)", () => {
    expect(scopeDeptIds(depts, null)).toBeNull();
  });
  it("국소: 자신 + 하위 부서", () => {
    expect([...scopeDeptIds(depts, "g1")!].sort()).toEqual(["b1", "b2", "g1"]);
  });
  it("부서: 그 부서만", () => {
    expect([...scopeDeptIds(depts, "b3")!]).toEqual(["b3"]);
    expect([...scopeDeptIds(depts, "s1")!]).toEqual(["s1"]);
  });
  it("주소 값 해석: 있는 부서코드만, 아니면 전체", () => {
    expect(parseStatsDept({ dept: "g2" }, depts)).toBe("g2");
    expect(parseStatsDept({ dept: "zz" }, depts)).toBeNull();
    expect(parseStatsDept({}, depts)).toBeNull();
    expect(parseStatsDept({ dept: ["b1", "b2"] }, depts)).toBe("b1");
  });
});

describe("집계", () => {
  const today = d("2026-11-13");
  const m = (p: Partial<StatsMember> & Pick<StatsMember, "personId">): StatsMember => ({
    commId: "c1",
    gender: "MALE",
    isPublic: false,
    type: "APPOINTED",
    birthDate: d("1970-01-01"),
    ...p,
  });
  const members = [
    m({ personId: "p1", commId: "c1", isPublic: true, type: "EX_OFFICIO", birthDate: d("1960-05-05") }), // 66
    m({ personId: "p1", commId: "c2", isPublic: true, birthDate: d("1960-05-05") }), // 같은 사람, 다른 위원회
    m({ personId: "p2", gender: "FEMALE", birthDate: d("1999-01-01") }), // 27
    m({ personId: "p3", gender: "FEMALE", birthDate: d("1956-11-13") }), // 70 (오늘 생일)
  ];
  const s = aggregateStats(["c1", "c2", "c3"], members, today);
  const counts = (arr: { key: string; count: number }[]) => Object.fromEntries(arr.map((x) => [x.key, x.count]));

  it("위원회 수 (위원 없는 위원회도 센다)", () => {
    expect(s.commCount).toBe(3);
  });
  it("위원 수는 위촉 건, 실인원은 중복 제외", () => {
    expect(s.memberCount).toBe(4);
    expect(s.personCount).toBe(3);
  });
  it("성별·구분·위촉유형 (위촉 건 기준)", () => {
    expect(counts(s.gender)).toEqual({ MALE: 2, FEMALE: 2 });
    expect(counts(s.publicType)).toEqual({ PUBLIC: 2, PRIVATE: 2 });
    expect(counts(s.appointType)).toEqual({ EX_OFFICIO: 1, APPOINTED: 3 });
  });
  it("연령대: 빈 구간도 0으로 모두 나온다", () => {
    expect(counts(s.ageBands)).toEqual({ A20: 1, A30: 0, A40: 0, A50: 0, A60: 2, A70: 1 });
  });
  it("분포 합계 = 위원 수", () => {
    for (const arr of [s.gender, s.publicType, s.appointType, s.ageBands]) {
      expect(arr.reduce((a, x) => a + x.count, 0)).toBe(s.memberCount);
    }
  });
  it("위원이 없으면 모두 0", () => {
    const e = aggregateStats([], [], today);
    expect([e.commCount, e.memberCount, e.personCount]).toEqual([0, 0, 0]);
    expect(e.ageBands.every((b) => b.count === 0)).toBe(true);
  });
});

describe("범위 안의 단위별 막대 (국소별·부서별)", () => {
  it("전체: 국소마다 하나(국소 + 하위 부서), 국소 밖의 부서(사업소)는 \"사업소\" 하나로 묶어 맨 뒤에", () => {
    const units = breakdownUnits([...depts, { deptId: "s2", parentId: null, type: "BUSEO" }], null)!;
    expect(units.map((u) => u.unitId)).toEqual(["g1", "g2", OFFICE_UNIT]);
    expect([...units[0].deptIds].sort()).toEqual(["b1", "b2", "g1"]);
    expect([...units[2].deptIds].sort()).toEqual(["s1", "s2"]);
  });
  it("전체: 사업소가 없으면 사업소 막대도 없다", () => {
    const units = breakdownUnits(depts.filter((x) => x.deptId !== "s1"), null)!;
    expect(units.map((u) => u.unitId)).toEqual(["g1", "g2"]);
  });
  it("국소: 하위 부서마다 하나 (국소 직속 막대는 없음)", () => {
    const units = breakdownUnits(depts, "g1")!;
    expect(units.map((u) => u.unitId)).toEqual(["b1", "b2"]);
    expect([...units[0].deptIds]).toEqual(["b1"]);
  });
  it("부서: 단위별 막대 없음", () => {
    expect(breakdownUnits(depts, "b1")).toBeNull();
    expect(breakdownUnits(depts, "s1")).toBeNull();
  });
  it("단위별 위원회 수·위원 수 (위원회가 없는 단위는 0)", () => {
    const units = breakdownUnits(depts, null)!;
    const comms = [
      { deptId: "b1", memberCount: 5 },
      { deptId: "b2", memberCount: 7 },
      { deptId: "b3", memberCount: 0 },
    ];
    expect(countByUnit(units, comms)).toEqual([
      { unitId: "g1", commCount: 2, memberCount: 12 },
      { unitId: "g2", commCount: 1, memberCount: 0 },
      { unitId: OFFICE_UNIT, commCount: 0, memberCount: 0 },
    ]);
  });
});

describe("연도별 회의 실적이 정한 횟수 이하인 위원회", () => {
  const comms = [
    { commId: "c1", meetingDates: ["2026-03-01", "2026-06-01", "2025-01-01"] },
    { commId: "c2", meetingDates: [] },
    { commId: "c3", meetingDates: ["2026-01-01", "2024-12-31"] },
  ];

  it("그 해 회의 수가 N회 이하인 위원회 (0회 포함)", () => {
    expect(lowMeetingComms(comms, 2026, 1).map((c) => [c.commId, c.count])).toEqual([
      ["c2", 0],
      ["c3", 1],
    ]);
    expect(lowMeetingComms(comms, 2026, 0).map((c) => c.commId)).toEqual(["c2"]);
    expect(lowMeetingComms(comms, 2026, 2).map((c) => c.commId)).toEqual(["c1", "c2", "c3"]);
    expect(lowMeetingComms(comms, 2025, 0).map((c) => c.commId)).toEqual(["c2", "c3"]);
  });

  it("횟수가 음수·소수면 0 이상 정수로 맞춘다", () => {
    expect(lowMeetingComms(comms, 2026, -3).map((c) => c.commId)).toEqual(["c2"]);
    expect(lowMeetingComms(comms, 2026, 1.7).map((c) => c.commId)).toEqual(["c2", "c3"]);
  });

  it("고를 수 있는 연도: 회의가 있었던 해 + 올해, 최근 순", () => {
    expect(meetingYears(comms, 2027)).toEqual([2027, 2026, 2025, 2024]);
    expect(meetingYears([], 2026)).toEqual([2026]);
  });
});

describe("위촉직 4개 이상 재임 중인 사람 수 (중복위촉)", () => {
  const ap = (personId: string, commId: string, over: Partial<DupAppoint> = {}): DupAppoint => ({
    personId,
    commId,
    type: "APPOINTED",
    active: true,
    commActive: true,
    commApproved: true,
    ...over,
  });
  const four = (p: string) => ["c1", "c2", "c3", "c4"].map((c) => ap(p, c));

  it("집계 대상 위원회 위촉직이 4개 이상인 사람만", () => {
    const appoints = [...four("p1"), ap("p2", "c1"), ap("p2", "c2"), ap("p2", "c3")];
    expect(multiAppointedPersons(appoints, null)).toEqual(["p1"]);
  });

  it("당연직·해촉·비활성·승인 대기 위원회는 세지 않는다", () => {
    const appoints = [
      ...["c1", "c2", "c3"].map((c) => ap("p1", c)),
      ap("p1", "c4", { type: "EX_OFFICIO" }),
      ap("p1", "c5", { active: false }),
      ap("p1", "c6", { commActive: false }),
      ap("p1", "c7", { commApproved: false }),
    ];
    expect(multiAppointedPersons(appoints, null)).toEqual([]);
  });

  it("범위(국소·부서)가 있으면 그 범위 위원회에 위촉직이 있는 사람만 — 건수는 시 전체로 센다", () => {
    const appoints = [...four("p1"), ...["c5", "c6", "c7", "c8"].map((c) => ap("p2", c))];
    expect(multiAppointedPersons(appoints, new Set(["c1"]))).toEqual(["p1"]);
    expect(multiAppointedPersons(appoints, new Set(["c9"]))).toEqual([]);
  });
});
