/**
 * 통계 데이터 (서버 전용). 계산 규칙은 `rules/stats-rules.ts`.
 * 개인 이름 등은 화면으로 보내지 않고 집계 숫자만 돌려준다 (부서 계정: 집계 수치만).
 */
import "server-only";
import { prisma } from "@/lib/db";
import { todayKST } from "@/lib/permissions";
import { formatDate } from "@/lib/rules/term";
import { COUNTED_COMM_WHERE } from "@/lib/rules/comm-rules";
import {
  aggregateStats,
  breakdownUnits,
  countByUnit,
  multiAppointedPersons,
  OFFICE_UNIT,
  scopeDeptIds,
  type StatsDept,
  type StatsResult,
  type UnitCount,
} from "@/lib/rules/stats-rules";

export type ScopeOption = { value: string; label: string; group: "국소" | "부서" };

/** 범위 선택지용 부서 목록 (활성 부서만). names: 부서코드 → 부서명 (단위별 막대 이름용) */
export async function loadStatsDepts(): Promise<{ depts: StatsDept[]; options: ScopeOption[]; names: Record<string, string> }> {
  const rows = await prisma.tB_Dept.findMany({
    where: { dept_activ: true },
    select: { dept_id: true, dept_name: true, dept_type: true, parentdept_id: true, parent: { select: { dept_name: true } } },
    orderBy: { dept_id: "asc" },
  });
  const depts = rows.map<StatsDept>((r) => ({ deptId: r.dept_id, parentId: r.parentdept_id, type: r.dept_type }));
  const options = rows
    .map<ScopeOption>((r) => ({
      value: r.dept_id,
      label: r.dept_type === "GUKSO" ? r.dept_name : r.parent ? `${r.parent.dept_name} > ${r.dept_name}` : r.dept_name,
      group: r.dept_type === "GUKSO" ? "국소" : "부서",
    })); // 부서코드 순 (조회 순서 그대로)
  return { depts, options, names: Object.fromEntries(rows.map((r) => [r.dept_id, r.dept_name])) };
}

/** 단위별 막대 한 줄 (전체 → 국소별, 국소 → 부서별) */
export type UnitStat = UnitCount & { label: string };

/** 범위(null = 전체)의 통계. units: 단위별 위원회 수·위원 수 (부서 범위면 null) */
export async function loadStats(
  depts: StatsDept[],
  deptId: string | null,
  names: Record<string, string>,
): Promise<StatsResult & { units: UnitStat[] | null }> {
  const scope = scopeDeptIds(depts, deptId);
  const comms = await prisma.tB_Comm.findMany({
    where: { ...COUNTED_COMM_WHERE, ...(scope ? { dept_id: { in: [...scope] } } : {}) },
    select: {
      comm_id: true,
      dept_id: true,
      appoints: {
        where: { appoint_activ: true },
        select: {
          appoint_type: true,
          pos: { select: { person: { select: { person_id: true, person_gender: true, is_public: true, birth_date: true } } } },
        },
      },
    },
  });
  const unitDefs = breakdownUnits(depts, deptId);
  const units = unitDefs
    ? countByUnit(
        unitDefs,
        comms.map((c) => ({ deptId: c.dept_id, memberCount: c.appoints.length })),
      ).map((u) => ({ ...u, label: u.unitId === OFFICE_UNIT ? "사업소" : (names[u.unitId] ?? u.unitId) }))
    : null;
  const result = aggregateStats(
    comms.map((c) => c.comm_id),
    comms.flatMap((c) =>
      c.appoints.map((a) => ({
        commId: c.comm_id,
        personId: a.pos.person.person_id,
        gender: a.pos.person.person_gender,
        isPublic: a.pos.person.is_public,
        type: a.appoint_type,
        birthDate: a.pos.person.birth_date,
      })),
    ),
    todayKST(),
  );
  return { ...result, units };
}

/** 회의 실적 화면용 위원회 (위원회명은 개인정보가 아니므로 보낸다) */
export type MeetingCommRow = { commId: string; name: string; meetingDates: string[] };

/**
 * 범위의 회의 실적 원자료와 중복위촉(위촉직 4개 이상) 인원.
 * - 회의: 범위 안 집계 대상 위원회별 회의 개최일 전부 → 화면이 연도·횟수를 바꿀 때마다 바로 다시 센다
 * - 중복위촉: 건수는 시 전체로 세고, 범위가 있으면 그 범위 위원회에 위촉직이 있는 사람만. 숫자만 돌려준다(이름 없음)
 */
export async function loadMeetingAndDupStats(
  depts: StatsDept[],
  deptId: string | null,
): Promise<{ meetingComms: MeetingCommRow[]; multiAppointedCount: number }> {
  const scope = scopeDeptIds(depts, deptId);
  const [comms, appoints] = await Promise.all([
    prisma.tB_Comm.findMany({
      where: { ...COUNTED_COMM_WHERE, ...(scope ? { dept_id: { in: [...scope] } } : {}) },
      select: { comm_id: true, comm_name: true, meetings: { select: { meeting_date: true } } },
      orderBy: { comm_id: "asc" },
    }),
    prisma.tB_Appoint.findMany({
      where: { appoint_activ: true, appoint_type: "APPOINTED" },
      select: {
        comm_id: true,
        appoint_type: true,
        appoint_activ: true,
        pos: { select: { person_id: true } },
        comm: { select: { comm_activ: true, comm_approved: true } },
      },
    }),
  ]);
  const multi = multiAppointedPersons(
    appoints.map((a) => ({
      personId: a.pos.person_id,
      commId: a.comm_id,
      type: a.appoint_type,
      active: a.appoint_activ,
      commActive: a.comm.comm_activ,
      commApproved: a.comm.comm_approved,
    })),
    scope ? new Set(comms.map((c) => c.comm_id)) : null,
  );
  return {
    meetingComms: comms.map((c) => ({
      commId: c.comm_id,
      name: c.comm_name,
      meetingDates: c.meetings.map((m) => formatDate(m.meeting_date)),
    })),
    multiAppointedCount: multi.length,
  };
}
