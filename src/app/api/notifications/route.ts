/**
 * 상단 알림 목록 (JSON) — 상단 바가 화면 이동·창 다시 보기·1분마다 다시 불러간다.
 * 사람이 쓰지 않아도 오는 자동 요청이라 "마지막 사용 시각"을 갱신하지 않는다(touch: false).
 * 그래서 이 요청만으로는 30분 미사용 로그아웃이 미뤄지지 않는다.
 */
import { NextResponse } from "next/server";
import { loadNotifications } from "@/lib/notifications";
import { requireUser } from "@/lib/permissions";

export async function GET() {
  const user = await requireUser({ touch: false });
  return NextResponse.json(await loadNotifications(user), { headers: { "Cache-Control": "no-store" } });
}
