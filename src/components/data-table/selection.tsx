"use client";

/**
 * 목록 표에서 행 하나를 체크박스로 고르는 도우미 (부서·직위명·사용자·위원회 목록).
 * 고른 행은 id로 기억하고 매번 최신 목록에서 다시 찾는다 → 수정·비활성화 뒤에도 바뀐 상태가 바로 반영된다.
 */
import { useState } from "react";
import type { RowData } from "@tanstack/react-table";
import type { DataColumn } from "./data-table-features";
import { RowCheckbox } from "./row-actions";

export function useRowSelection<T extends RowData>(
  rows: T[],
  {
    getId,
    getLabel,
    canSelect = () => true,
    disabledReason,
  }: {
    getId: (row: T) => string;
    /** 체크박스 이름 (화면 읽기 프로그램: "○○ 선택") */
    getLabel: (row: T) => string;
    canSelect?: (row: T) => boolean;
    disabledReason?: string;
  },
) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((r) => getId(r) === selectedId && canSelect(r)) ?? null;

  /** 표 맨 왼쪽 체크박스 열 */
  const selectColumn: DataColumn<T> = {
    id: "select",
    header: () => <span className="sr-only">선택</span>,
    enableSorting: false,
    enableGlobalFilter: false,
    cell: ({ row }) => {
      const r = row.original;
      const ok = canSelect(r);
      return (
        <RowCheckbox
          label={getLabel(r)}
          checked={selected !== null && getId(selected) === getId(r)}
          disabled={!ok}
          disabledReason={disabledReason}
          onChange={(on) => setSelectedId(on ? getId(r) : null)}
        />
      );
    },
  };

  return {
    selected,
    clear: () => setSelectedId(null),
    selectColumn,
    isRowSelected: (r: T) => selected !== null && getId(selected) === getId(r),
  };
}
