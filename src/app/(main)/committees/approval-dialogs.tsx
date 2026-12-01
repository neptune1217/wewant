"use client";

/**
 * 위원회 등록 승인·반려 (총괄) — 위원회 목록·상세·홈이 함께 쓴다.
 * 반려는 사유가 필수이고, 사유는 담당자에게 그대로 보인다.
 */
import { Check, Undo2 } from "lucide-react";
import { useState } from "react";
import { ConfirmDialog } from "@/components/form/confirm-dialog";
import { FieldError, FormDialog } from "@/components/form/form-dialog";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { approveComm, rejectComm } from "./actions";

export type ApprovalTarget = { id: string; name: string; deptLabel: string; mngName: string };

export function ApproveDialog({ target, onClose }: { target: ApprovalTarget; onClose: () => void }) {
  return (
    <ConfirmDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="위원회 승인"
      description={
        <p>
          <b>{target.name}</b>({target.deptLabel}, 담당 {target.mngName})을(를) 승인합니다. 승인하면 통계 등 집계에
          포함됩니다.
        </p>
      }
      confirmLabel="승인"
      onConfirm={() => approveComm(target.id)}
    />
  );
}

export function RejectDialog({ target, onClose }: { target: ApprovalTarget; onClose: () => void }) {
  return (
    <FormDialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="위원회 등록 반려"
      description={`${target.name}(${target.deptLabel}, 담당 ${target.mngName}) 등록 요청을 돌려보냅니다. 담당자가 사유를 보고 고친 뒤 다시 요청할 수 있습니다.`}
      action={rejectComm}
      submitLabel="반려"
    >
      <input type="hidden" name="comm_id" value={target.id} />
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="reject_reason">
          반려 사유 <span className="text-destructive">*</span>
        </Label>
        <textarea
          id="reject_reason"
          name="reject_reason"
          rows={3}
          maxLength={200}
          autoFocus
          placeholder="예: 근거 법령명이 빠졌습니다. 법령명을 넣어 다시 요청해 주세요."
          className="w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none transition-[border-color,box-shadow] hover:border-brand-accent/60 focus-visible:border-brand-accent focus-visible:ring-3 focus-visible:ring-brand-accent/20"
        />
        <FieldError name="reject_reason" />
      </div>
    </FormDialog>
  );
}

/** [승인] [반려] 버튼 한 쌍 + 각 확인 창 (홈 승인 요청 목록용) */
export function ApprovalButtons({ target }: { target: ApprovalTarget }) {
  const [open, setOpen] = useState<"approve" | "reject" | null>(null);
  return (
    <>
      <Button size="sm" onClick={() => setOpen("approve")}>
        <Check aria-hidden /> 승인
      </Button>
      <Button size="sm" variant="outline" onClick={() => setOpen("reject")} className="text-destructive hover:text-destructive">
        <Undo2 aria-hidden /> 반려
      </Button>
      {open === "approve" && <ApproveDialog target={target} onClose={() => setOpen(null)} />}
      {open === "reject" && <RejectDialog target={target} onClose={() => setOpen(null)} />}
    </>
  );
}
