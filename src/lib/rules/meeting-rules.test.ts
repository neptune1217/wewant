import { describe, expect, it } from "vitest";
import { MeetingSchema } from "@/lib/validation/meeting";
import { meetingsOfYear, meetingYearSummary } from "./meeting-rules";

const m = (id: string, date: string) => ({ meetingId: id, date });

describe("회의내역 — 연도별 목록", () => {
  const all = [m("m3", "2026-09-01"), m("m1", "2025-12-31"), m("m2", "2026-03-12"), m("m4", "2026-03-12"), m("m5", "2027-01-01")];

  it("그 해(1월 1일~12월 31일)에 열린 회의만, 개최일 순서로", () => {
    expect(meetingsOfYear(all, 2026).map((x) => x.meetingId)).toEqual(["m2", "m4", "m3"]);
  });

  it("같은 날 회의는 고유코드 순서", () => {
    expect(meetingsOfYear([m("m9", "2026-03-12"), m("m2", "2026-03-12")], 2026).map((x) => x.meetingId)).toEqual(["m2", "m9"]);
  });

  it("회의가 없는 해는 빈 목록", () => {
    expect(meetingsOfYear(all, 2020)).toEqual([]);
  });

  it("연도별 건수 — 다른 해에 회의가 있는지 알려 준다", () => {
    expect(meetingYearSummary(all)).toEqual({ 2025: 1, 2026: 3, 2027: 1 });
  });
});

const valid = {
  meeting_name: "제1차 정기회의",
  meeting_date: "2026-03-12",
  meeting_type: "REGULAR",
  meeting_method: "FACE",
};

describe("회의 입력 검사 — 회의명칭·개최일·회의유형·개최방식은 필수", () => {
  it("필수 칸만 있어도 저장할 수 있고, 빈 선택 칸은 null", () => {
    const r = MeetingSchema.parse({ ...valid, attendee_cnt: "", main_content: "", place: "", remark: "" });
    expect(r.meeting_name).toBe("제1차 정기회의");
    expect(r.meeting_date.toISOString().slice(0, 10)).toBe("2026-03-12");
    expect(r.attendee_cnt).toBeNull();
    expect(r.main_content).toBeNull();
    expect(r.place).toBeNull();
    expect(r.remark).toBeNull();
  });

  it.each(["meeting_name", "meeting_date", "meeting_type", "meeting_method"])("%s가 비면 오류", (field) => {
    const r = MeetingSchema.safeParse({ ...valid, [field]: "" });
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues[0].path).toEqual([field]);
  });

  it("회의유형은 정기회의·임시회의, 개최방식은 대면·서면·영상만", () => {
    expect(MeetingSchema.safeParse({ ...valid, meeting_type: "EXTRA", meeting_method: "VIDEO" }).success).toBe(true);
    expect(MeetingSchema.safeParse({ ...valid, meeting_method: "WRITTEN" }).success).toBe(true);
    expect(MeetingSchema.safeParse({ ...valid, meeting_type: "OTHER" }).success).toBe(false);
    expect(MeetingSchema.safeParse({ ...valid, meeting_method: "PHONE" }).success).toBe(false);
  });

  it("참석인원은 0 이상 정수", () => {
    expect(MeetingSchema.parse({ ...valid, attendee_cnt: "12" }).attendee_cnt).toBe(12);
    expect(MeetingSchema.safeParse({ ...valid, attendee_cnt: "-1" }).success).toBe(false);
    expect(MeetingSchema.safeParse({ ...valid, attendee_cnt: "2.5" }).success).toBe(false);
    expect(MeetingSchema.safeParse({ ...valid, attendee_cnt: "열" }).success).toBe(false);
  });

  it("없는 날짜는 오류", () => {
    expect(MeetingSchema.safeParse({ ...valid, meeting_date: "2026-02-30" }).success).toBe(false);
  });

  it("주요내용은 길게(2000자), 회의명칭은 100자까지", () => {
    expect(MeetingSchema.safeParse({ ...valid, main_content: "가".repeat(2000) }).success).toBe(true);
    expect(MeetingSchema.safeParse({ ...valid, main_content: "가".repeat(2001) }).success).toBe(false);
    expect(MeetingSchema.safeParse({ ...valid, meeting_name: "가".repeat(101) }).success).toBe(false);
  });
});
