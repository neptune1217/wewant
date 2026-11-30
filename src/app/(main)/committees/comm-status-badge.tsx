import { Badge } from "@/components/ui/badge";
import { COMM_STATUS_LABEL, type CommStatus } from "@/lib/rules/comm-rules";

/** 위원회 상태: 운영 중(초록) / 승인 대기(주황) / 비활성(회색) — 점 하나로 상태를 빠르게 알아보게 */
export function CommStatusBadge({ status }: { status: CommStatus }) {
  const variant = status === "ACTIVE" ? "success" : status === "PENDING" ? "warning" : "outline";
  return (
    <Badge variant={variant} className="gap-1.5">
      <span aria-hidden className="size-1.5 rounded-full bg-current opacity-80" />
      {COMM_STATUS_LABEL[status]}
    </Badge>
  );
}
