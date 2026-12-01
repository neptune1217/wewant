/**
 * 회의내역 규칙 (순수 함수, DB와 무관)
 * 날짜는 "YYYY-MM-DD" 문자열로 다룬다(위원회 상세가 화면에 넘기는 모양).
 */

type DatedMeeting = { meetingId: string; date: string };

/** 그 해에 열린 회의만, 개최일 → 고유코드 순서 */
export function meetingsOfYear<T extends DatedMeeting>(meetings: T[], year: number): T[] {
  const prefix = `${year}-`;
  return meetings
    .filter((x) => x.date.startsWith(prefix))
    .sort((a, b) => a.date.localeCompare(b.date) || a.meetingId.localeCompare(b.meetingId));
}

/** 연도별 회의 건수 (연도 이동 버튼 옆 안내용) */
export function meetingYearSummary(meetings: DatedMeeting[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const x of meetings) {
    const y = Number(x.date.slice(0, 4));
    out[y] = (out[y] ?? 0) + 1;
  }
  return out;
}

/** 회의유형·개최방식 한글 표기 (DB에는 한글로 저장, 코드에서는 영문 값) */
export const MEETING_TYPE_LABEL = { REGULAR: "정기회의", EXTRA: "임시회의" } as const;
export const MEETING_METHOD_LABEL = { FACE: "대면", WRITTEN: "서면", VIDEO: "영상" } as const;
export type MeetingTypeCode = keyof typeof MEETING_TYPE_LABEL;
export type MeetingMethodCode = keyof typeof MEETING_METHOD_LABEL;
