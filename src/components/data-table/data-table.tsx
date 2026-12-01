"use client";

/**
 * 공통 목록 표 — 검색창, 선택 필터, 열 머리글 클릭 정렬, 건수 표시, 50행씩 페이지 나누기, 빈 상태 안내.
 * 데이터는 서버 화면(page)이 권한 확인 후 읽어서 넘긴다. 이 부품은 화면 안에서만 거른다.
 */
import { useId, useState, type ReactNode } from "react";
import { cn } from "@/lib/utils";
import {
  useTable,
  type ColumnFiltersState,
  type PaginationState,
  type RowData,
  type SortingState,
} from "@tanstack/react-table";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search, SearchX } from "lucide-react";
import { EmptyState } from "@/components/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { features, type DataColumn } from "./data-table-features";

/** 선택 필터 정의. value가 ALL이면 거르지 않는다. 열에는 filterFn: "equalsString"을 준다 */
export type SelectFilter = {
  columnId: string;
  label: string;
  options: { value: string; label: string }[];
  /** 처음 선택값 (예: 활성만 보기) */
  defaultValue?: string;
};

export const ALL = "__all__";
export const PAGE_SIZE = 50;

/**
 * 행 작업 열(id "actions")은 표가 화면보다 넓어 가로로 밀려도 오른쪽 끝에 붙어 있게 한다.
 * 붙은 칸은 아래 내용이 비치지 않도록 바탕색을 채우고(행에 마우스를 올린 색 포함), 왼쪽에 옅은 그림자를 둔다.
 */
const ACTIONS_COLUMN = "actions";
const STICKY_EDGE = "sticky right-0 shadow-[-10px_0_10px_-10px_rgb(23_21_50/0.18)]";
const STICKY_HEAD = `${STICKY_EDGE} z-20 bg-[color-mix(in_srgb,var(--muted)_70%,var(--card))]`;
const STICKY_CELL = `${STICKY_EDGE} z-[1] bg-card [tr:hover>&]:bg-[color-mix(in_srgb,var(--selected)_60%,var(--card))]`;

export function DataTable<TData extends RowData>({
  columns,
  data,
  searchPlaceholder = "검색",
  filters = [],
  toolbar,
  emptyMessage = "표시할 항목이 없습니다.",
  hiddenColumns = [],
  searchable = true,
  showCount = true,
  isRowSelected,
  actionBar,
}: {
  columns: DataColumn<TData>[];
  data: TData[];
  searchPlaceholder?: string;
  filters?: SelectFilter[];
  /** 오른쪽 위 버튼 자리 (예: 등록) */
  toolbar?: ReactNode;
  emptyMessage?: string;
  /** 필터에만 쓰고 화면에는 보이지 않을 열 */
  hiddenColumns?: string[];
  /** 표 안의 검색칸 (서버에서 거른 결과를 그대로 보여 줄 때는 false) */
  searchable?: boolean;
  /** 표 위 건수 표시 (화면이 따로 건수를 보여 주면 false) */
  showCount?: boolean;
  /** 선택된 행 강조 (체크박스로 고르는 표) */
  isRowSelected?: (row: TData) => boolean;
  /** 조회 조건 아래·표 위에 한 줄로 두는 작업 버튼 (체크박스로 고른 행에 동작) */
  actionBar?: ReactNode;
}) {
  const tableId = useId();
  const [sorting, setSorting] = useState<SortingState>([]);
  const [globalFilter, setGlobalFilter] = useState("");
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>(() =>
    filters
      .filter((f) => f.defaultValue && f.defaultValue !== ALL)
      .map((f) => ({ id: f.columnId, value: f.defaultValue })),
  );
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize: PAGE_SIZE });

  const table = useTable({
    features,
    data,
    columns,
    state: {
      sorting,
      globalFilter,
      columnFilters,
      pagination,
      columnVisibility: Object.fromEntries(hiddenColumns.map((id) => [id, false])),
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    onColumnFiltersChange: setColumnFilters,
    onPaginationChange: setPagination,
    globalFilterFn: "includesString",
  });

  const rows = table.getRowModel().rows; // 지금 페이지의 행
  const total = table.getFilteredRowModel().rows.length; // 검색·필터 후 전체 건수
  const pageCount = Math.max(1, table.getPageCount());
  const from = total === 0 ? 0 : pagination.pageIndex * pagination.pageSize + 1;
  const to = Math.min(total, (pagination.pageIndex + 1) * pagination.pageSize);
  const defaultFilterCount = filters.filter((f) => f.defaultValue && f.defaultValue !== ALL).length;
  const filtered = globalFilter.trim() !== "" || columnFilters.length > defaultFilterCount;
  const toFirstPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }));

  const filterValue = (columnId: string) =>
    (columnFilters.find((f) => f.id === columnId)?.value as string | undefined) ?? ALL;
  const setFilter = (columnId: string, value: string) => {
    toFirstPage();
    setColumnFilters((prev) => [
      ...prev.filter((f) => f.id !== columnId),
      ...(value === ALL ? [] : [{ id: columnId, value }]),
    ]);
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-end gap-x-2 gap-y-3">
        {searchable && (
          <div className="flex w-full flex-col gap-1.5 sm:w-64">
            <label htmlFor={`${tableId}-search`} className="text-xs font-medium text-muted-foreground">
              검색
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id={`${tableId}-search`}
                value={globalFilter}
                onChange={(e) => {
                  toFirstPage();
                  setGlobalFilter(e.target.value);
                }}
                placeholder={searchPlaceholder}
                className="pl-8"
              />
            </div>
          </div>
        )}
        {/* 조회 조건: 필드명은 선택칸 위에, 선택칸 안에는 값만 */}
        {filters.map((f) => (
          <div key={f.columnId} className="flex w-full flex-col gap-1.5 sm:w-auto">
            <label htmlFor={`${tableId}-${f.columnId}`} className="text-xs font-medium text-muted-foreground">
              {f.label}
            </label>
            <Select value={filterValue(f.columnId)} onValueChange={(v) => setFilter(f.columnId, v)}>
              <SelectTrigger id={`${tableId}-${f.columnId}`} className="w-full sm:w-auto sm:min-w-32">
                <SelectValue placeholder="전체" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>전체</SelectItem>
                {f.options.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        ))}
        {showCount && (
          <span className="flex h-9 items-center text-[13px] text-muted-foreground tabular-nums" aria-live="polite">
            {total}건
          </span>
        )}
        {toolbar && <div className="ml-auto flex gap-2">{toolbar}</div>}
      </div>

      {actionBar}

      <div className="overflow-hidden rounded-lg border border-border bg-card">
        <div className="max-h-[70vh] overflow-auto">
          <Table>
            <TableHeader className="sticky top-0 z-10">
              {table.getHeaderGroups().map((hg) => (
                <TableRow key={hg.id}>
                  {hg.headers.map((header) => {
                    const canSort = header.column.getCanSort();
                    const sorted = header.column.getIsSorted();
                    return (
                      <TableHead
                        key={header.id}
                        className={cn("whitespace-nowrap", header.column.id === ACTIONS_COLUMN && STICKY_HEAD)}
                        aria-sort={sorted === "asc" ? "ascending" : sorted === "desc" ? "descending" : undefined}
                      >
                        {header.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={header.column.getToggleSortingHandler()}
                            className="group/sort -mx-1 inline-flex items-center gap-1 rounded px-1 transition-colors hover:text-foreground"
                          >
                            <table.FlexRender header={header} />
                            {sorted === "asc" ? (
                              <ArrowUp className="size-3.5 text-brand-accent" aria-hidden />
                            ) : sorted === "desc" ? (
                              <ArrowDown className="size-3.5 text-brand-accent" aria-hidden />
                            ) : (
                              <ArrowUpDown className="size-3.5 opacity-0 transition-opacity group-hover/sort:opacity-50" aria-hidden />
                            )}
                          </button>
                        ) : (
                          <table.FlexRender header={header} />
                        )}
                      </TableHead>
                    );
                  })}
                </TableRow>
              ))}
            </TableHeader>
            <TableBody>
              {rows.length === 0 ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell colSpan={columns.length} className="p-0">
                    {filtered ? (
                      <EmptyState icon={SearchX} title="검색 결과가 없습니다" description="검색어나 필터를 바꿔 보세요." />
                    ) : (
                      <EmptyState title={emptyMessage} />
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id} data-state={isRowSelected?.(row.original) ? "selected" : undefined}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className={cn(cell.column.id === ACTIONS_COLUMN && STICKY_CELL)}>
                        <table.FlexRender cell={cell} />
                      </TableCell>
                    ))}
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        {total > pagination.pageSize && (
          <div className="flex items-center justify-between gap-2 border-t border-border px-3 py-2 text-[13px] text-muted-foreground">
            <span className="tabular-nums">
              {from}–{to} / {total}건
            </span>
            <div className="flex items-center gap-1">
              <Button variant="ghost" size="icon-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="이전 페이지">
                <ChevronLeft aria-hidden />
              </Button>
              <span className="px-1 tabular-nums">
                {pagination.pageIndex + 1} / {pageCount}
              </span>
              <Button variant="ghost" size="icon-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="다음 페이지">
                <ChevronRight aria-hidden />
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
