"use client";

/** 위원회 상세의 수정·비활성화·삭제·승인·반려·다시 요청 버튼 (편집 권한이 있을 때만 화면에 나온다. 서버도 다시 확인한다) */
import { Archive, Ban, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ConfirmDialog } from "@/components/form/confirm-dialog";
import { DeleteChoiceDialog } from "@/components/form/delete-choice-dialog";
import { Button } from "@/components/ui/button";
import type { CommStatus } from "@/lib/rules/comm-rules";
import { deleteComm, resubmitComm, setCommActive } from "../actions";
import { ApprovalButtons } from "../approval-dialogs";
import { CommFormDialog, type CommEditPayload, type CommFormOptions } from "../comm-form";

export function CommDetailActions({
  isAdmin,
  status,
  formOptions,
  current,
  currentLabels,
  name,
  memberCount,
  recordTotal,
  approvalTarget,
}: {
  isAdmin: boolean;
  status: CommStatus;
  formOptions: CommFormOptions;
  current: CommEditPayload;
  currentLabels: { dept?: string; manager?: string };
  name: string;
  memberCount: number;
  /** 위촉 기록(해촉 포함) + 회의내역 수. 0이면 삭제(잘못 입력)할 수 있다 */
  recordTotal: number;
  /** 승인·반려 창에 보여 줄 위원회 정보 */
  approvalTarget: { id: string; name: string; deptLabel: string; mngName: string };
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [resubmitting, setResubmitting] = useState(false);
  const active = status !== "INACTIVE";

  return (
    <div className="flex gap-2">
      {isAdmin && status === "PENDING" && <ApprovalButtons target={approvalTarget} />}
      {status === "REJECTED" && (
        <Button onClick={() => setResubmitting(true)}>
          <Send aria-hidden /> 승인 다시 요청
        </Button>
      )}
      <Button variant="outline" onClick={() => setEditing(true)}>
        수정
      </Button>
      <Button variant="outline" onClick={() => setToggling(true)}>
        {active ? "비활성화" : "활성화"}
      </Button>
      {recordTotal === 0 && (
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
      <DeleteChoiceDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={`위원회 삭제 — ${name}`}
        target={<b>{name}</b>}
        wrongHint="잘못 등록한 위원회를 아예 없앱니다."
        alternative={
          active
            ? {
                label: "폐지된 위원회입니다",
                hint: "실제로 운영되다 없어진 경우 — 비활성화로 기록을 남깁니다",
                icon: Ban,
                onSelect: () => setToggling(true),
              }
            : {
                label: "실제로 있었던 위원회입니다",
                hint: "이미 비활성화되어 있으므로 지우지 않고 그대로 둡니다",
                icon: Archive,
                onSelect: () => {},
              }
        }
        onConfirm={() => deleteComm(current.id)}
        onSuccess={() => router.push("/committees")}
      />
      <ConfirmDialog
        open={resubmitting}
        onOpenChange={setResubmitting}
        title="승인 다시 요청"
        description={
          <p>
            반려 사유대로 고치셨나요? <b>{name}</b>을(를) 다시 승인 대기로 돌리고 총괄담당자에게 알립니다.
          </p>
        }
        confirmLabel="다시 요청"
        onConfirm={() => resubmitComm(current.id)}
      />
    </div>
  );
}
