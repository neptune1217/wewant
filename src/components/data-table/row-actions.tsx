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
          ? "text-destructive hover:border-destructive/30 hover:bg-danger-soft hover:text-destructive"
          : "text-success hover:border-success/30 hover:bg-success-soft hover:text-success",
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
