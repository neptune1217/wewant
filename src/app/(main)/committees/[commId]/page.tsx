import { FileSpreadsheet, Lock } from "lucide-react";
import { PageHeader, Panel } from "@/components/page-header";
import { PageCrumbs } from "@/components/layout/shell-context";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { buttonVariants } from "@/components/ui/button";
import { prisma } from "@/lib/db";
import { getDupSummaries } from "@/lib/duplicates";
import {
  APPOINT_KIND_LABEL,
  APPOINT_TYPE_LABEL,
  END_REASON_LABEL,
  GENDER_LABEL,
  INST_BASIS_LABEL,
  INST_TYPE_LABEL,
  OP_TYPE_LABEL,
} from "@/lib/enum-labels";
import { canEditPerson, canRequestAccess, getCommAccess, isAdmin, todayKST, type CurrentUser } from "@/lib/permissions";
import { reappointCount, type AppointLite } from "@/lib/rules/appoint-rules";
import { commStatus, formatCapacity, isUnderCapacity } from "@/lib/rules/comm-rules";
import { appointDeletePlan } from "@/lib/rules/delete-rules";
import { dDay, formatDate } from "@/lib/rules/term";
import { termModeLabel } from "@/lib/rules/term-mode-rules";
import { Meetings, type MeetingRow } from "./meetings";
import { Roster, type MeetingOption, type RosterRow } from "./roster";
import { loadCommFormOptions, toCommEditPayload } from "../comm-options";
import { CommStatusBadge } from "../comm-status-badge";
import { AccessRequestPanel } from "./access-request-panel";
import { CommDetailActions } from "./comm-detail-actions";

/** 일시를 한국 시간 "YYYY-MM-DD HH:mm"으로 */
const kstDateTime = (d: Date) =>
  d.toLocaleString("sv-SE", { timeZone: "Asia/Seoul", hour12: false }).slice(0, 16);

export const metadata: Metadata = { title: "위원회 상세 | 춘천시 위원회·위원 통합관리" };

export default async function CommitteeDetailPage({ params }: PageProps<"/committees/[commId]">) {
  const { commId } = await params;
  const access = await getCommAccess(commId);
  if (!access) notFound();
  const { user, comm, canView, canEdit, myAccess } = access;
  const myViewUntil = myAccess.viewUntil ? formatDate(myAccess.viewUntil) : null;

  // 위치 표시: 위원회 › 위원회명
  const crumbs = <PageCrumbs items={[{ label: "위원회", href: "/committees" }, { label: comm.comm_name }]} />;

  // 열람 권한이 없으면 위원회 이름과 안내만 보여 준다 (상세 값은 화면으로 보내지 않는다)
  if (!canView) {
    return (
      <section className="flex flex-col items-start gap-5">
        {crumbs}
        <PageHeader
          title={comm.comm_name}
          description={`이 위원회의 상세 정보와 위원 명부는 담당자(${comm.mng_user.user_name})와 총괄담당자만 볼 수 있습니다.`}
        />
        <AccessRequestPanel
          commId={comm.comm_id}
          commName={comm.comm_name}
          kind={myAccess.kind}
          viewUntil={myViewUntil}
          canRequest={canRequestAccess(user, { mngUserId: comm.mng_user_id })}
        />
      </section>
    );
  }

  // 비활성(폐지·운영 중단) 위원회는 위원 명부·회의내역을 조회만 (서버 동작도 inactiveCommLock으로 막는다)
  const canEditRecords = canEdit && comm.comm_activ;
  const status = commStatus({ active: comm.comm_activ, approved: comm.comm_approved, rejected: comm.rejected_at !== null });
  const dept = comm.dept.parent ? `${comm.dept.parent.dept_name} > ${comm.dept.dept_name}` : comm.dept.dept_name;
  const info: [string, string][] = [
    ["위원회 코드", comm.comm_id],
    ["소관부서", dept],
    ["담당자", `${comm.mng_user.user_name} (${comm.mng_user.dept.dept_name}, 내선 ${comm.mng_user.phone})`],
    ["설치근거", INST_BASIS_LABEL[comm.inst_basis]],
    ["설치유형", INST_TYPE_LABEL[comm.inst_type]],
    ["근거법령", comm.legal_1 ?? "-"],
    ["근거 자치법규", comm.legal_2 ?? "-"],
    ["운영형태", OP_TYPE_LABEL[comm.op_type]],
    [
      "현원 / 정원",
      `${comm._count.appoints}명 / ${formatCapacity(comm.member_cap_min, comm.member_cap)}${
        comm.comm_activ && isUnderCapacity(comm._count.appoints, comm.member_cap_min) ? " (정원 미달)" : ""
      }`,
    ],
    ["임기", termModeLabel(comm.term_mode, comm.term_yr)],
    [
      "연임 가능횟수",
      comm.term_mode !== "FIXED" || comm.reappoint_num === null
        ? "해당 없음"
        : comm.reappoint_num === 0
          ? "연임 불가"
          : `${comm.reappoint_num}회`,
    ],
    [
      "승인",
      comm.comm_approved
        ? comm.approved_at
          ? `${comm.approved_at.toLocaleDateString("ko-KR", { timeZone: "Asia/Seoul" })}${comm.approver ? ` (${comm.approver.user_name})` : ""}`
          : "승인됨"
        : "승인 대기 — 총괄담당자가 승인하면 통계 등에 포함됩니다",
    ],
  ];

  const formOptions = canEdit ? await loadCommFormOptions(user) : null;

  return (
    <section className="flex flex-col gap-5">
      {crumbs}
      <PageHeader
        title={comm.comm_name}
        badge={<CommStatusBadge status={status} />}
        description={`${dept} · 담당 ${comm.mng_user.user_name}`}
        actions={
          formOptions && (
          <CommDetailActions
            isAdmin={isAdmin(user)}
            status={status}
            formOptions={formOptions}
            current={toCommEditPayload(comm)}
            currentLabels={{ dept: comm.dept.dept_name, manager: comm.mng_user.user_name }}
            name={comm.comm_name}
            memberCount={comm._count.appoints}
            approvalTarget={{ id: comm.comm_id, name: comm.comm_name, deptLabel: dept, mngName: comm.mng_user.user_name }}
            recordTotal={
              (await prisma.tB_Appoint.count({ where: { comm_id: comm.comm_id } })) +
              (await prisma.tB_Meeting.count({ where: { comm_id: comm.comm_id } }))
            }
          />
          )
        }
      />

      {status === "REJECTED" && (
        <div role="status" className="flex flex-col gap-1 rounded-md border border-destructive/25 bg-danger-soft px-4 py-3 text-sm">
          <p className="font-semibold text-destructive">등록 요청이 반려되었습니다</p>
          <p className="whitespace-pre-wrap text-foreground">사유: {comm.reject_reason}</p>
          <p className="text-xs text-muted-foreground">
            {comm.rejecter?.user_name ?? "총괄담당자"} · {comm.rejected_at ? kstDateTime(comm.rejected_at) : ""}
            {canEdit && " — 내용을 고친 뒤 위의 \"승인 다시 요청\" 버튼을 누르세요."}
          </p>
        </div>
      )}

      {canEdit && !comm.comm_activ && (
        <p role="status" className="flex items-start gap-2 rounded-md border border-border bg-muted/60 px-3 py-2 text-sm">
          <Lock className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span>
            <b>비활성(폐지·운영 중단) 위원회</b>입니다. 위원 명부와 회의내역은 조회만 할 수 있습니다. 바꿔야 하면 먼저 위쪽
            &lsquo;활성화&rsquo;로 위원회를 다시 활성화하세요.
          </span>
        </p>
      )}

      {!canEdit && (
        <p className="rounded-md border border-brand-soft bg-info-soft text-brand px-3 py-2 text-sm">
          읽기 전용 열람 중입니다{myViewUntil ? ` — ${myViewUntil}까지` : ""}. 수정·위촉은 담당자({comm.mng_user.user_name})와
          총괄담당자만 할 수 있습니다.
        </p>
      )}

      <Panel title="기본 정보" bodyClassName="p-0">
        <dl className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
          {info.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5 border-b border-border/70 px-5 py-3 sm:[&:nth-last-child(-n+2)]:border-b-0 xl:[&:nth-last-child(-n+3)]:border-b-0">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="text-sm text-foreground tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
      </Panel>

      <div className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-section-title text-lg">위원 명부</h2>
          {canEditRecords && (
            <Link href={`/committees/${comm.comm_id}/import`} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <FileSpreadsheet aria-hidden /> 엑셀로 일괄 등록
            </Link>
          )}
        </div>
        <Roster
          rows={await loadRosterRows(comm.comm_id, user, canEditRecords)}
          canEdit={canEditRecords}
          termMode={comm.term_mode}
          options={
            canEditRecords
              ? {
                  commId: comm.comm_id,
                  commActive: comm.comm_activ,
                  termMode: comm.term_mode,
                  termYr: comm.term_yr,
                  reappointNum: comm.reappoint_num,
                  meetings: comm.term_mode === "PER_MEETING" ? await loadMeetingOptions(comm.comm_id) : [],
                  memberCap: comm.member_cap,
                  today: formatDate(todayKST()),
                  apposOptions: (
                    await prisma.tB_Ap_Position.findMany({ where: { appos_activ: true }, orderBy: { appos_id: "asc" } })
                  ).map((a) => ({ value: a.appos_id, label: a.appos_name })),
                }
              : null
          }
        />
      </div>

      <div className="flex flex-col gap-3">
        <h2 className="text-section-title text-lg">회의내역</h2>
        <Meetings
          commId={comm.comm_id}
          rows={await loadMeetingRows(comm.comm_id)}
          canEdit={canEditRecords}
          thisYear={todayKST().getUTCFullYear()}
        />
      </div>
    </section>
  );
}

/** 회의별 위촉: 위촉할 회의 선택지와 회의 종료 해촉용 인원·심의 종료일 (최근 회의 먼저) */
async function loadMeetingOptions(commId: string): Promise<MeetingOption[]> {
  const meetings = await prisma.tB_Meeting.findMany({
    where: { comm_id: commId },
    orderBy: [{ meeting_date: "desc" }, { meeting_id: "desc" }],
    select: {
      meeting_id: true,
      meeting_name: true,
      meeting_date: true,
      appoints: { where: { appoint_activ: true }, select: { expire_due: true } },
    },
  });
  return meetings.map((m) => {
    const ends = m.appoints.map((a) => a.expire_due).filter((d): d is Date => d !== null);
    const endDue = ends.length ? new Date(Math.max(...ends.map((d) => d.getTime()))) : null;
    return {
      id: m.meeting_id,
      label: `${formatDate(m.meeting_date)} · ${m.meeting_name}`,
      date: formatDate(m.meeting_date),
      activeCount: m.appoints.length,
      endDue: endDue ? formatDate(endDue) : null,
    };
  });
}

/** 회의내역 행 (열람 권한이 있으면 모두 볼 수 있는 정보) */
async function loadMeetingRows(commId: string): Promise<MeetingRow[]> {
  const meetings = await prisma.tB_Meeting.findMany({
    where: { comm_id: commId },
    orderBy: [{ meeting_date: "asc" }, { meeting_id: "asc" }],
  });
  return meetings.map((m) => ({
    meetingId: m.meeting_id,
    name: m.meeting_name,
    date: formatDate(m.meeting_date),
    attendeeCnt: m.attendee_cnt,
    type: m.meeting_type,
    method: m.meeting_method,
    mainContent: m.main_content,
    place: m.place,
    remark: m.remark,
  }));
}

/** 위원 명부 행 만들기. 인물 수정·소속직위 변경용 값은 편집 권한이 있을 때만 싣는다. */
async function loadRosterRows(commId: string, user: CurrentUser, canEdit: boolean): Promise<RosterRow[]> {
  const today = todayKST();
  const appoints = await prisma.tB_Appoint.findMany({
    where: { comm_id: commId },
    include: {
      appos: true,
      pos: {
        include: {
          person: { include: { positions: { where: { pos_activ: true }, orderBy: { pos_id: "asc" } } } },
        },
      },
    },
    orderBy: [{ appoint_activ: "desc" }, { appos_id: "asc" }, { appoint_start: "asc" }],
  });

  const lites: AppointLite[] = appoints.map((a) => ({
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

  // 인물 수정 권한: 그 인물의 위촉 건(모든 위원회)이 모두 본인 담당이어야 한다
  const personIds = [...new Set(lites.map((l) => l.personId))];
  // 중복위촉 경고 아이콘 (위촉직 4개 이상) — 위원회명만 담는다
  const dup = await getDupSummaries(personIds);
  const allOfPersons = canEdit
    ? await prisma.tB_Appoint.findMany({
        where: { pos: { person_id: { in: personIds } } },
        select: { pos: { select: { person_id: true } }, comm: { select: { mng_user_id: true } } },
      })
    : [];
  const commsByPerson = new Map<string, { mngUserId: string }[]>();
  for (const a of allOfPersons) {
    const list = commsByPerson.get(a.pos.person_id) ?? [];
    list.push({ mngUserId: a.comm.mng_user_id });
    commsByPerson.set(a.pos.person_id, list);
  }

  // 삭제(잘못 입력) 가능: 같은 위원회·같은 인물의 가장 최근 건만
  const deletable = new Map<string, boolean>(); // 위촉 건 → 삭제하면 앞 건을 되살리는지
  if (canEdit) {
    for (const pid of personIds) {
      const chain = appoints
        .filter((a) => a.pos.person_id === pid)
        .map((a) => ({
          appointId: a.appoint_id,
          kind: a.appoint_kind,
          start: a.appoint_start,
          active: a.appoint_activ,
          endReason: a.end_reason,
        }));
      for (const c of chain) {
        const plan = appointDeletePlan(chain, c.appointId);
        if (!("error" in plan)) deletable.set(c.appointId, plan.restoreId !== null);
      }
    }
  }

  return appoints.map((a) => {
    const person = a.pos.person;
    const editable = canEdit && canEditPerson(user, commsByPerson.get(person.person_id) ?? []);
    return {
      appointId: a.appoint_id,
      personId: person.person_id,
      name: person.person_name,
      genderLabel: GENDER_LABEL[person.person_gender],
      birthYear: String(person.birth_date.getUTCFullYear()),
      isPublic: person.is_public,
      posId: a.pos_id,
      posLabel: `${a.pos.org_name} ${a.pos.pos_name}`,
      apposId: a.appos_id,
      apposName: a.appos.appos_name,
      type: a.appoint_type,
      typeLabel: APPOINT_TYPE_LABEL[a.appoint_type],
      kindLabel: APPOINT_KIND_LABEL[a.appoint_kind],
      start: formatDate(a.appoint_start),
      expireDue: a.expire_due ? formatDate(a.expire_due) : null,
      end: a.appoint_end ? formatDate(a.appoint_end) : null,
      endReasonLabel: a.end_reason ? END_REASON_LABEL[a.end_reason] : null,
      active: a.appoint_activ,
      activeValue: a.appoint_activ ? "Y" : "N",
      dday: a.appoint_activ && a.expire_due ? dDay(a.expire_due, today) : null,
      reappointCount: reappointCount(lites, commId, person.person_id, a.appoint_id),
      canDelete: deletable.has(a.appoint_id),
      restoresPrev: deletable.get(a.appoint_id) ?? false,
      dup: dup.get(person.person_id),
      person: canEdit
        ? {
            personId: person.person_id,
            name: person.person_name,
            genderLabel: GENDER_LABEL[person.person_gender],
            birthDate: formatDate(person.birth_date),
            isPublic: person.is_public,
            positions: person.positions.map((p) => ({ posId: p.pos_id, label: `${p.org_name} ${p.pos_name}` })),
            dup: dup.get(person.person_id)!,
          }
        : undefined,
      personEdit: editable
        ? {
            person_name: person.person_name,
            person_gender: person.person_gender,
            birth_date: formatDate(person.birth_date),
            is_public: person.is_public,
          }
        : undefined,
    };
  });
}
