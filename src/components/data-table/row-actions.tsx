"use client";

/**
 * 목록 표 행 작업 버튼 (위원회·부서·직위명·사용자 표가 함께 쓴다).
 * 테두리 있는 작은 버튼 + 아이콘, 폭을 고정해 행마다 줄이 맞는다.
 * 비활성화는 빨간 글자, 다시 활성화는 초록 글자.
 */
import { Ban, Pencil, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function EditButton({ onClick }: { onClick: () => void }) {
  return (
    <Button size="sm" variant="outline" onClick={onClick} className="w-[4.5rem]">
      <Pencil aria-hidden /> 수정
    </Button>
  );
}

export function ActiveToggleButton({ active, onClick }: { active: boolean; onClick: () => void }) {
  return (
    <Button
      size="sm"
      variant="outline"
      onClick={onClick}
      className={cn(
        "w-[6.5rem]",
        active
          ? DANGER_BUTTON
          : SUCCESS_BUTTON,
      )}
    >
      {active ? <Ban aria-hidden /> : <RotateCcw aria-hidden />}
      {active ? "비활성화" : "활성화"}
    </Button>
  );
}

/** 행 작업 버튼 묶음 (오른쪽 정렬) */
export function RowActions({ children }: { children: React.ReactNode }) {
  return <div className="flex items-center justify-end gap-1.5">{children}</div>;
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
 * 표 위 작업 줄 — 체크박스로 고른 행의 이름과 작업 버튼을 한 줄에 둔다.
 * 고른 행이 없으면 안내 문구를 보여 주고, 버튼은 각 화면이 흐리게(disabled) 만든다.
 */
export function SelectionBar({
  selectedLabel,
  placeholder,
  ariaLabel,
  children,
}: {
  selectedLabel: string | null;
  placeholder: string;
  ariaLabel: string;
  children: React.ReactNode;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className="flex flex-wrap items-center gap-1.5 rounded-lg border border-border bg-muted/40 px-3 py-2"
    >
      <span className="mr-2 min-w-0 truncate text-[13px]" aria-live="polite">
        {selectedLabel ? (
          <>
            <span className="text-muted-foreground">선택: </span>
            <b className="font-medium">{selectedLabel}</b>
          </>
        ) : (
          <span className="text-muted-foreground">{placeholder}</span>
        )}
      </span>
      {children}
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
