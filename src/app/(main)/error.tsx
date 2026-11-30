"use client";

/** 화면을 그리다 오류가 났을 때 — 다시 시도 */
import { TriangleAlert } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="rounded-lg border border-border bg-card">
      <EmptyState
        icon={TriangleAlert}
        tone="danger"
        title="화면을 불러오지 못했습니다"
        description="잠시 뒤 다시 시도하세요. 계속되면 총괄담당자에게 알려 주세요."
        action={<Button onClick={reset}>다시 시도</Button>}
      />
    </div>
  );
}
