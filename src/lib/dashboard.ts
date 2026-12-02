/**
 * 홈 대시보드 데이터 (서버 전용). 계산 규칙은 `rules/dashboard-rules.ts`.
 *
 * 활성 위원회만 본다.
 * - 위원회 구성 요약: **본인이 담당자(mng_user_id)인 위원회만** — 총괄도 같다. 올해 회의 실적 포함
 *   (승인 대기인 내 위원회도 "승인 대기" 표시와 함께 보인다)
 * - 임기만료 알림: 부서 계정은 본인 담당 위원회, 총괄은 전체 위원회의 재임 중 위촉직 (승인 대기 위원회 포함 — 할 일이므로)
 */
import "server-only";
import { prisma } from "@/lib/db";
import { isAdmin, todayKST, type CurrentUser } from "@/lib/permissions";
import {
  expiryAlerts,
  memberRatios,
  yearMeetingStat,
  type ExpiryLevel,
  type Ratios,
} from "@/lib/rules/dashboard-rules";
import { formatDate } from "@/lib/rules/term";
import { inExpiryAlerts } from "@/lib/rules/term-mode-rules";

export type CommSummary = {
  commId: string;
  commName: string;
  approved: boolean;
  /** 정원(범위 정원이면 최대 정원) */
  memberCap: number;
  /** 범위 정원의 최소 정원 (고정 정원이면 null) */
  memberCapMin: number | null;
  ratios: Ratios;
  /** 올해(한국 날짜 기준) 회의 개최 횟수와 가장 최근 회의일 */
  meetingCount: number;
  lastMeetingDate: string | null;
};

export type ExpiryAlertRow = {
  appointId: string;
  commId: string;
  commName: string;
  name: string;
  apposName: string;
  expireDue: string;
  dday: number;
  level: ExpiryLevel;
};

export type Dashboard = {
  /** 본인 담당 위원회별 구성 요약 */
  comms: CommSummary[];
  alerts: ExpiryAlertRow[];
};

export async function loadDashboard(user: CurrentUser): Promise<Dashboard> {
  const today = todayKST();
  const comms = await prisma.tB_Comm.findMany({
    where: { comm_activ: true, ...(isAdmin(user) ? {} : { mng_user_id: user.userId }) },
    select: {
      comm_id: true,
      comm_name: true,
      mng_user_id: true,
      comm_approved: true,
      term_mode: true,
      member_cap: true,
      member_cap_min: true,
      meetings: { select: { meeting_date: true } },
      appoints: {
        where: { appoint_activ: true },
        select: {
          appoint_id: true,
          appoint_type: true,
          appoint_activ: true,
          expire_due: true,
          appos: { select: { appos_name: true } },
          pos: { select: { person: { select: { person_name: true, person_gender: true, is_public: true } } } },
        },
      },
    },
    orderBy: { comm_name: "asc" },
  });

  const summaries: CommSummary[] = comms
    .filter((c) => c.mng_user_id === user.userId)
    .map((c) => {
      const meeting = yearMeetingStat(
        c.meetings.map((m) => formatDate(m.meeting_date)),
        today.getUTCFullYear(),
      );
      return {
    commId: c.comm_id,
    commName: c.comm_name,
    approved: c.comm_approved,
    memberCap: c.member_cap,
    memberCapMin: c.member_cap_min,
    ratios: memberRatios(
      c.appoints.map((a) => ({ gender: a.pos.person.person_gender, isPublic: a.pos.person.is_public })),
    ),
    meetingCount: meeting.count,
    lastMeetingDate: meeting.lastDate,
      };
    });

  const alerts = expiryAlerts(
    // 회의별 위촉 위원회는 임기만료 알림 대신 "회의 종료 해촉"으로 처리한다
    comms.filter((c) => inExpiryAlerts(c.term_mode)).flatMap((c) =>
      c.appoints.map((a) => ({
        appointId: a.appoint_id,
        type: a.appoint_type,
        active: a.appoint_activ,
        expireDue: a.expire_due,
        commId: c.comm_id,
        commName: c.comm_name,
        name: a.pos.person.person_name,
        apposName: a.appos.appos_name,
      })),
    ),
    today,
  ).map<ExpiryAlertRow>((a) => ({
    appointId: a.appointId,
    commId: a.commId,
    commName: a.commName,
    name: a.name,
    apposName: a.apposName,
    expireDue: formatDate(a.expireDue!),
    dday: a.dday,
    level: a.level,
  }));

  return { comms: summaries, alerts };
}
