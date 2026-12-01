"use client";

/**
 * 목록 표의 선택·작업 부품 (위원회·위원 명부·부서·직위명·사용자 표가 함께 쓴다).
 * 체크박스로 행 하나를 고르고, 표 위 작업 줄(SelectionBar)의 버튼으로 처리한다.
 */
import { Ban, CircleCheck, RotateCcw, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function ActiveToggleButton({
  active,
  onClick,
  disabled = false,
}: {
  active: boolean;
  onClick: () => void;
  disabled?: boolean;
}) {
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={onClick}
      disabled={disabled}
      className={cn("w-[6.5rem]", !disabled && (active ? DANGER_BUTTON : SUCCESS_BUTTON))}
    >
      {active ? <Ban aria-hidden /> : <RotateCcw aria-hidden />}
      {active ? "비활성화" : "활성화"}
    </Button>
  );
}

/** 목록에서 행 하나를 고르는 체크박스 (위원회 목록·위원 명부). 한 번에 하나만 고른다 */
export function RowCheckbox({
  label,
  checked,
  disabled = false,
  disabledReason,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled?: boolean;
  disabledReason?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <input
      type="checkbox"
      checked={checked}
      disabled={disabled}
      onChange={(e) => onChange(e.target.checked)}
      aria-label={`${label} 선택`}
      title={disabled ? disabledReason : undefined}
      className="size-4 cursor-pointer align-middle accent-brand disabled:cursor-not-allowed disabled:opacity-30"
    />
  );
}

/**
 * 작업 줄 — 행을 고르면 결과 상자의 머리줄(건수·등록 버튼 자리)을 이 줄이 대신한다.
 * 왼쪽: 고른 항목, 가운데: 그 항목에 쓸 수 있는 작업 버튼, 오른쪽: 선택 해제.
 * 각 화면은 고른 행이 있을 때만 이 부품을 DataTable의 actionBar로 넘긴다.
 */
export function SelectionBar({
  selectedLabel,
  onClear,
  ariaLabel,
  children,
}: {
  selectedLabel: string;
  onClear: () => void;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div role="group" aria-label={ariaLabel} className="flex w-full flex-wrap items-center gap-x-3 gap-y-2">
      <p className="flex min-w-0 items-center gap-1.5 text-sm" aria-live="polite">
        <CircleCheck className="size-4 shrink-0 text-brand" aria-hidden />
        <b className="truncate font-semibold text-brand">{selectedLabel}</b>
        <span className="shrink-0 text-muted-foreground">선택됨</span>
      </p>
      <span className="hidden h-5 w-px bg-brand-soft sm:block" aria-hidden />
      <div className="flex flex-wrap items-center gap-1.5">{children}</div>
      <Button variant="ghost" size="sm" onClick={onClear} className="ml-auto text-muted-foreground">
        <X aria-hidden /> 선택 해제
      </Button>
    </div>
  );
}

/** 위험한 작업(비활성화·해촉·삭제) 버튼의 빨간 글자 */
export const DANGER_BUTTON = "text-destructive hover:border-destructive/30 hover:bg-danger-soft hover:text-destructive";
/** 다시 활성화 버튼의 초록 글자 */
export const SUCCESS_BUTTON = "text-success hover:border-success/30 hover:bg-success-soft hover:text-success";

/**
 * 눌리지 않는 버튼은 마우스를 올려도 안내가 안 떠서, 바깥 칸에 이유를 단다.
 * reason이 없으면 그냥 버튼만.
 */
export function WithReason({ reason, children }: { reason?: string | null; children: React.ReactNode }) {
  return reason ? (
    <span title={reason} className="inline-flex">
      {children}
    </span>
  ) : (
    <>{children}</>
  );
}
