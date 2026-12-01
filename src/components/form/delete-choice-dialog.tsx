"use client";

/**
 * 2단계 삭제 확인 (위원 명부의 위촉 건, 위원회가 함께 쓴다).
 * 1단계: "잘못 입력해서 지우려는지" / "실제로 끝난 기록(해촉·폐지)인지" 다시 묻는다.
 *        후자를 고르면 이 창을 닫고 해촉·비활성화 창으로 넘긴다(onAlternative).
 * 2단계: 복구할 수 없다는 경고를 한 번 더 보여 주고, 삭제를 눌러야 서버 동작을 실행한다.
 */
import { ArrowLeft, ChevronRight, Eraser, TriangleAlert, type LucideIcon } from "lucide-react";
import { useState, useTransition, type ReactNode } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import type { FormActionResult } from "./form-dialog";

export type DeleteAlternative = {
  /** 예: "해촉하려고 합니다" */
  label: string;
  /** 예: "임기만료·사임·해임 등 실제로 그만둔 경우" */
  hint: string;
  icon: LucideIcon;
  /** 이 창을 닫은 뒤 부른다 (해촉·비활성화 창 열기) */
  onSelect: () => void;
};

export function DeleteChoiceDialog<T>({
  open,
  onOpenChange,
  title,
  target,
  wrongHint,
  alternative,
  warning,
  onConfirm,
  onSuccess,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** 무엇을 지우는지 한 줄 (예: 홍길동 님의 위원 위촉 건) */
  target: ReactNode;
  /** "잘못 입력" 선택지 아래 설명 */
  wrongHint: string;
  alternative: DeleteAlternative;
  /** 2단계 경고에 덧붙일 내용 (선택) */
  warning?: ReactNode;
  onConfirm: () => Promise<FormActionResult<T>>;
  onSuccess?: (result: { message: string; data?: T }) => void;
}) {
  const [step, setStep] = useState<"choose" | "confirm">("choose");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setStep("choose");
      setError(null);
    }
    onOpenChange(next);
  };

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogContent className="sm:max-w-md">
        {step === "choose" ? (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>{title}</AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="flex flex-col gap-1">
                  <p>{target}</p>
                  <p className="font-medium text-foreground">어떤 상황인가요?</p>
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            <div className="flex flex-col gap-2">
              <ChoiceButton
                icon={Eraser}
                label="잘못 입력해서 지우려고 합니다"
                hint={wrongHint}
                onClick={() => setStep("confirm")}
              />
              <ChoiceButton
                icon={alternative.icon}
                label={alternative.label}
                hint={alternative.hint}
                onClick={() => {
                  handleOpenChange(false);
                  alternative.onSelect();
                }}
              />
            </div>
            <AlertDialogFooter>
              <AlertDialogCancel>취소</AlertDialogCancel>
            </AlertDialogFooter>
          </>
        ) : (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle className="flex items-center gap-2 text-destructive">
                <TriangleAlert className="size-5" aria-hidden /> 정말 삭제할까요?
              </AlertDialogTitle>
              <AlertDialogDescription asChild>
                <div className="flex flex-col gap-2">
                  <p>{target}</p>
                  <p className="rounded-md bg-danger-soft px-3 py-2 font-medium text-destructive">
                    삭제하면 복구할 수 없습니다.
                  </p>
                  {warning}
                </div>
              </AlertDialogDescription>
            </AlertDialogHeader>
            {error && (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            )}
            <AlertDialogFooter>
              <Button variant="ghost" disabled={pending} onClick={() => setStep("choose")} className="sm:mr-auto">
                <ArrowLeft aria-hidden /> 이전
              </Button>
              <AlertDialogCancel disabled={pending}>취소</AlertDialogCancel>
              <Button
                variant="destructive"
                disabled={pending}
                onClick={() =>
                  startTransition(async () => {
                    const result = await onConfirm();
                    if (result.ok) {
                      handleOpenChange(false);
                      toast.success(result.message);
                      onSuccess?.(result);
                    } else {
                      setError(result.message);
                    }
                  })
                }
              >
                {pending ? "처리 중…" : "삭제"}
              </Button>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function ChoiceButton({
  icon: Icon,
  label,
  hint,
  onClick,
}: {
  icon: LucideIcon;
  label: string;
  hint: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group flex w-full items-center gap-3 rounded-lg border border-border bg-card px-3 py-2.5 text-left transition-colors hover:border-brand-soft hover:bg-selected focus-visible:ring-3 focus-visible:ring-brand-accent/30 focus-visible:outline-none"
    >
      <Icon className="size-5 shrink-0 text-muted-foreground" aria-hidden />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="text-sm font-medium">{label}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
    </button>
  );
}
