/**
 * 통계 규칙 (순수 함수, DB와 무관)
 *
 * - 범위: 전체 / 국소(자신 + 하위 부서) / 부서. 위원회는 소관부서 기준으로 범위에 든다
 * - 세는 대상: 집계 대상 위원회(활성+승인)와 그 위원회의 재임 중 위원(위촉 건)
 * - 위원 수는 위촉 건 기준(한 사람이 두 위원회면 2), 실인원은 person_id 중복 제외
 * - 연령대는 오늘(한국 날짜) 기준 만 나이
 */

import { DUP_WARN_THRESHOLD, isCountedDupAppoint, type DupAppoint } from "./duplicate-rules";

export type StatsDept = { deptId: string; parentId: string | null; type: "GUKSO" | "BUSEO" };

export type StatsMember = {
  commId: string;
  personId: string;
  gender: "MALE" | "FEMALE";
  isPublic: boolean;
  type: "EX_OFFICIO" | "APPOINTED";
  birthDate: Date;
};

/** 연령대 (2026-12-01 변경: 20대~70대 이상). 20세 미만은 드물어 20대에 넣는다 */
export const AGE_BANDS = [
  { key: "A20", label: "20대" },
  { key: "A30", label: "30대" },
  { key: "A40", label: "40대" },
  { key: "A50", label: "50대" },
  { key: "A60", label: "60대" },
  { key: "A70", label: "70대 이상" },
] as const;
export type AgeBandKey = (typeof AGE_BANDS)[number]["key"];

/** 만 나이. 2월 29일생은 평년에 3월 1일부터 한 살 더 (날짜 비교로 자연히 그렇게 된다) */
export function ageOn(birth: Date, today: Date): number {
  let age = today.getUTCFullYear() - birth.getUTCFullYear();
  const beforeBirthday =
    today.getUTCMonth() < birth.getUTCMonth() ||
    (today.getUTCMonth() === birth.getUTCMonth() && today.getUTCDate() < birth.getUTCDate());
  if (beforeBirthday) age--;
  return age;
}

export function ageBand(age: number): AgeBandKey {
  if (age < 30) return "A20";
  if (age < 40) return "A30";
  if (age < 50) return "A40";
  if (age < 60) return "A50";
  if (age < 70) return "A60";
  return "A70";
}

/** 주소의 dept 값 → 있는 부서코드면 그 값, 아니면 null(전체) */
export function parseStatsDept(params: Record<string, string | string[] | undefined>, depts: StatsDept[]): string | null {
  const raw = params.dept;
  const v = (Array.isArray(raw) ? raw[0] : raw)?.trim();
  return v && depts.some((x) => x.deptId === v) ? v : null;
}

/** 범위에 드는 부서코드 (null = 전체). 국소는 자신과 바로 아래 부서 */
export function scopeDeptIds(depts: StatsDept[], deptId: string | null): Set<string> | null {
  if (!deptId) return null;
  const self = depts.find((x) => x.deptId === deptId);
  if (!self) return new Set();
  if (self.type === "BUSEO") return new Set([deptId]);
  return new Set([deptId, ...depts.filter((x) => x.parentId === deptId).map((x) => x.deptId)]);
}

/** 국소에 속하지 않은 부서(사업소)들을 묶은 막대의 코드 (데이터모델: "사업소" 묶음) */
export const OFFICE_UNIT = "OFFICES";

/** 범위 안 단위별 막대의 단위: 막대 하나(unitId)에 묶이는 부서들 */
export type StatsUnit = { unitId: string; deptIds: Set<string> };

/**
 * 범위 안을 나눌 단위 (부서코드 순).
 * - 전체: 국소마다 하나(국소 + 하위 부서). 국소에 속하지 않은 부서(사업소)는 "사업소" 하나로 묶어 맨 뒤에
 * - 국소: 하위 부서마다 하나 (국소 직속 위원회는 현실에 없으므로 막대를 두지 않는다)
 * - 부서: null (단위별 막대 없음)
 */
export function breakdownUnits(depts: StatsDept[], deptId: string | null): StatsUnit[] | null {
  const byCode = (a: StatsDept, b: StatsDept) => a.deptId.localeCompare(b.deptId);
  if (!deptId) {
    const units = depts
      .filter((x) => x.type === "GUKSO")
      .sort(byCode)
      .map((x) => ({ unitId: x.deptId, deptIds: scopeDeptIds(depts, x.deptId)! }));
    const offices = depts.filter((x) => x.type === "BUSEO" && x.parentId === null);
    return offices.length ? [...units, { unitId: OFFICE_UNIT, deptIds: new Set(offices.map((x) => x.deptId)) }] : units;
  }
  const self = depts.find((x) => x.deptId === deptId);
  if (!self || self.type === "BUSEO") return null;
  return depts
    .filter((x) => x.parentId === deptId)
    .sort(byCode)
    .map((x) => ({ unitId: x.deptId, deptIds: new Set([x.deptId]) }));
}

export type UnitCount = { unitId: string; commCount: number; memberCount: number };

/** 단위별 위원회 수와 위원(재임 중 위촉 건) 수. 위원회가 없는 단위는 0 */
export function countByUnit(units: StatsUnit[], comms: { deptId: string; memberCount: number }[]): UnitCount[] {
  return units.map((u) => {
    const mine = comms.filter((c) => u.deptIds.has(c.deptId));
    return { unitId: u.unitId, commCount: mine.length, memberCount: mine.reduce((n, c) => n + c.memberCount, 0) };
  });
}

export type Bucket = { key: string; label: string; count: number };

export type StatsResult = {
  commCount: number;
  memberCount: number;
  personCount: number;
  gender: Bucket[];
  publicType: Bucket[];
  appointType: Bucket[];
  ageBands: Bucket[];
};

/**
 * @param commIds 범위 안 집계 대상 위원회 (위원이 없어도 센다)
 * @param members 그 위원회들의 재임 중 위원(위촉 건)
 */
export function aggregateStats(commIds: string[], members: StatsMember[], today: Date): StatsResult {
  const count = (pred: (m: StatsMember) => boolean) => members.filter(pred).length;
  const ages = members.map((m) => ageBand(ageOn(m.birthDate, today)));
  return {
    commCount: commIds.length,
    memberCount: members.length,
    personCount: new Set(members.map((m) => m.personId)).size,
    gender: [
      { key: "MALE", label: "남", count: count((m) => m.gender === "MALE") },
      { key: "FEMALE", label: "여", count: count((m) => m.gender === "FEMALE") },
    ],
    publicType: [
      { key: "PUBLIC", label: "공무원", count: count((m) => m.isPublic) },
      { key: "PRIVATE", label: "민간", count: count((m) => !m.isPublic) },
    ],
    appointType: [
      { key: "EX_OFFICIO", label: "당연직", count: count((m) => m.type === "EX_OFFICIO") },
      { key: "APPOINTED", label: "위촉직", count: count((m) => m.type === "APPOINTED") },
    ],
    ageBands: AGE_BANDS.map((b) => ({ key: b.key, label: b.label, count: ages.filter((a) => a === b.key).length })),
  };
}

/** 회의 실적 집계용 위원회 (회의 개최일 "YYYY-MM-DD" 목록) */
export type MeetingComm = { commId: string; meetingDates: string[] };

/**
 * 그 해 회의 개최 횟수가 max회 이하인 위원회 (0회 포함). 입력 순서를 유지하고 그 해 횟수를 함께 돌려준다.
 * max는 0 이상 정수로 맞춘다(음수 → 0, 소수 → 내림).
 */
export function lowMeetingComms<T extends MeetingComm>(comms: T[], year: number, max: number): (T & { count: number })[] {
  const limit = Math.max(0, Math.floor(Number.isFinite(max) ? max : 0));
  const prefix = `${year}-`;
  return comms
    .map((c) => ({ ...c, count: c.meetingDates.filter((d) => d.startsWith(prefix)).length }))
    .filter((c) => c.count <= limit);
}

/** 회의 실적에서 고를 수 있는 연도: 회의가 있었던 해 + 올해, 최근 순 */
export function meetingYears(comms: MeetingComm[], thisYear: number): number[] {
  const years = new Set<number>([thisYear]);
  for (const c of comms) for (const d of c.meetingDates) years.add(Number(d.slice(0, 4)));
  return [...years].sort((a, b) => b - a);
}

/**
 * 집계 대상 위원회 위촉직을 DUP_WARN_THRESHOLD(4)개 이상 가지고 지금 재임 중인 사람 (person_id 목록).
 * 건수는 시 전체 위원회로 센다. scope(위원회 고유코드)가 있으면 그 범위 위원회에 위촉직이 있는 사람만 남긴다.
 */
export function multiAppointedPersons(appoints: DupAppoint[], scope: Set<string> | null): string[] {
  const commsOf = new Map<string, Set<string>>();
  for (const a of appoints) {
    if (!isCountedDupAppoint(a)) continue;
    const set = commsOf.get(a.personId) ?? new Set<string>();
    set.add(a.commId);
    commsOf.set(a.personId, set);
  }
  return [...commsOf.entries()]
    .filter(([, comms]) => comms.size >= DUP_WARN_THRESHOLD)
    .filter(([, comms]) => !scope || [...comms].some((c) => scope.has(c)))
    .map(([personId]) => personId)
    .sort();
}
