/** 홈 — 내 열람 요청 상태 (내가 다른 담당자의 위원회에 낸 요청). 처리할 요청은 todo-panel.tsx */
import Link from "next/link";
import { AccessStatusBadge } from "@/components/access-status-badge";
import type { AccessStatusKind } from "@/lib/rules/access-rules";

export type MyReqRow = {
  reqId: string;
  commId: string;
  commName: string;
  reqAt: string;
  kind: AccessStatusKind;
  viewUntil: string | null;
};

export function MyRequests({ mine }: { mine: MyReqRow[] }) {
  return (
    <section id="my-requests" className="flex h-full scroll-mt-20 flex-col gap-3 rounded-lg border border-border bg-card p-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-section-title">내 열람 요청</h2>
        {mine.length > 0 && <span className="text-xs text-muted-foreground">최근 {mine.length}건</span>}
      </div>
      {mine.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          보낸 요청이 없습니다. 다른 담당자의 위원회는 상세 화면이나 중복위촉 조회에서 열람을 요청할 수 있습니다.
        </p>
      ) : (
        <ul className="-my-1 max-h-72 divide-y overflow-y-auto">
          {mine.map((r) => (
            <li key={r.reqId} className="flex items-center justify-between gap-2 py-2 text-sm">
              <span className="min-w-0">
                <Link href={`/committees/${r.commId}`} className="block truncate underline-offset-4 hover:underline">
                  {r.commName}
                </Link>
                <span className="text-xs text-muted-foreground">{r.reqAt} 요청</span>
              </span>
              <AccessStatusBadge kind={r.kind} viewUntil={r.viewUntil} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
