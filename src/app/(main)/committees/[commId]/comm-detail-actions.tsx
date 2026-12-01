"use client";

/** 위원회 상세의 수정·비활성화·삭제·승인 버튼 (편집 권한이 있을 때만 화면에 나온다. 서버도 다시 확인한다) */
import { Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/form/confirm-dialog";
import { Button } from "@/components/ui/button";
import type { CommStatus } from "@/lib/rules/comm-rules";
import { approveComm, deleteComm, setCommActive } from "../actions";
import { CommFormDialog, type CommEditPayload, type CommFormOptions } from "../comm-form";

export function CommDetailActions({
  isAdmin,
  status,
  formOptions,
  current,
  currentLabels,
  name,
  memberCount,
  appointTotal,
}: {
  isAdmin: boolean;
  status: CommStatus;
  formOptions: CommFormOptions;
  current: CommEditPayload;
  currentLabels: { dept?: string; manager?: string };
  name: string;
  memberCount: number;
  /** 해촉 포함 위촉 기록 수. 0이면 삭제(잘못 입력)할 수 있다 */
  appointTotal: number;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [approving, setApproving] = useState(false);
  const active = status !== "INACTIVE";

  return (
    <div className="flex gap-2">
      {isAdmin && status === "PENDING" && <Button onClick={() => setApproving(true)}>승인</Button>}
      <Button variant="outline" onClick={() => setEditing(true)}>
        수정
      </Button>
      <Button variant="outline" onClick={() => setToggling(true)}>
        {active ? "비활성화" : "활성화"}
      </Button>
      {appointTotal === 0 && (
        <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setDeleting(true)}>
          <Trash2 aria-hidden /> 삭제
        </Button>
      )}

      <CommFormDialog
        open={editing}
        onOpenChange={setEditing}
        current={current}
        currentLabels={currentLabels}
        options={formOptions}
      />
      <ConfirmDialog
        open={toggling}
        onOpenChange={setToggling}
        title={active ? "위원회 비활성화" : "위원회 다시 활성화"}
        description={
          active ? (
            <>
              <p>
                <b>{name}</b>을(를) 비활성화(폐지)합니다. 통계와 중복위촉 집계에서 빠집니다.
              </p>
              {memberCount > 0 && (
                <p className="mt-2">재임 중인 위원 {memberCount}명의 위촉 기록은 그대로 남습니다.</p>
              )}
            </>
          ) : (
            <p>
              <b>{name}</b>을(를) 다시 활성화합니다.
            </p>
          )
        }
        confirmLabel={active ? "비활성화" : "활성화"}
        destructive={active}
        onConfirm={() => setCommActive(current.id, !active)}
      />
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title="위원회 삭제 (잘못 입력)"
        description={
          <div className="flex flex-col gap-2">
            <p>
              <b>{name}</b>을(를) <b>완전히 삭제</b>합니다. 삭제하면 되돌릴 수 없습니다(무엇을 지웠는지는 변경 이력에 남습니다).
            </p>
            <p className="text-muted-foreground">
              잘못 등록한 경우에만 삭제하세요. 실제로 운영되다 폐지된 위원회는 &lsquo;비활성화&rsquo;로 기록을 남겨야 합니다.
            </p>
          </div>
        }
        confirmLabel="삭제"
        destructive
        onConfirm={() => deleteComm(current.id)}
        onSuccess={() => router.push("/committees")}
      />
      <ConfirmDialog
        open={approving}
        onOpenChange={setApproving}
        title="위원회 승인"
        description={
          <p>
            <b>{name}</b>을(를) 승인합니다. 승인하면 통계 등 집계에 포함됩니다.
          </p>
        }
        confirmLabel="승인"
        onConfirm={() => approveComm(current.id)}
      />
    </div>
  );
}
