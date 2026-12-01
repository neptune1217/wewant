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
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, RotateCcw, Search, SearchX, X } from "lucide-react";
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

/** 체크박스 열(id "select")은 좁게 고정 */
const SELECT_COLUMN = "select";
const SELECT_CELL = "w-10 pr-0";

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
  selectionHint,
  resultLabel = "전체",
  headerStart,
  emptyAction,
}: {
  columns: DataColumn<TData>[];
  data: TData[];
  searchPlaceholder?: string;
  filters?: SelectFilter[];
  /** 결과 상자 머리줄 오른쪽 버튼 자리 (예: 등록, 엑셀 내보내기) */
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
  /** 행을 골랐을 때 결과 상자 머리줄을 대신하는 작업 줄 (SelectionBar). 고른 행이 없으면 null */
  actionBar?: ReactNode;
  /** 고른 행이 없을 때 건수 옆에 보이는 안내 (체크박스로 고르는 표) */
  selectionHint?: string;
  /** 건수 앞 말 (예: 전체 12건, 조회 결과 12건) */
  resultLabel?: string;
  /** 결과 상자 머리줄 맨 앞에 둘 것 (예: 회의내역의 연도 이동) */
  headerStart?: ReactNode;
  /** 빈 목록 안내 아래에 둘 것 (예: 회의가 있는 다른 연도 바로가기) */
  emptyAction?: ReactNode;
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

  // 기본값과 다르게 고른 조회 조건 (칩으로 보여 주고 하나씩 풀 수 있게)
  const activeChips = [
    ...(globalFilter.trim() ? [{ key: "__search", label: `검색: ${globalFilter.trim()}`, clear: () => setGlobalFilter("") }] : []),
    ...filters.flatMap((f) => {
      const v = filterValue(f.columnId);
      const def = f.defaultValue ?? ALL;
      if (v === def) return [];
      const valueLabel = v === ALL ? "전체" : (f.options.find((o) => o.value === v)?.label ?? v);
      return [{ key: f.columnId, label: `${f.label}: ${valueLabel}`, clear: () => setFilter(f.columnId, def) }];
    }),
  ];
  const resetAll = () => {
    toFirstPage();
    setGlobalFilter("");
    setColumnFilters(
      filters
        .filter((f) => f.defaultValue && f.defaultValue !== ALL)
        .map((f) => ({ id: f.columnId, value: f.defaultValue })),
    );
  };
  const hasConditions = searchable || filters.length > 0;
  // 선택칸이 두 개 이하면 검색칸과 한 줄에 둔다(상자가 쓸데없이 높아지지 않게)
  const compact = filters.length <= 2;

  return (
    <div className="flex flex-col gap-4">
      {/* ① 조회 조건 상자: 검색칸 한 줄 + 같은 폭 격자의 선택칸 + 적용 중인 조건 칩 */}
      {hasConditions && (
        <section aria-label="조회 조건" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
          <div className={cn("flex flex-col gap-3", compact && "sm:flex-row sm:items-end")}>
          {searchable && (
            <div className="relative min-w-0 flex-1">
              <label htmlFor={`${tableId}-search`} className="sr-only">
                검색
              </label>
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                id={`${tableId}-search`}
                type="search"
                value={globalFilter}
                onChange={(e) => {
                  toFirstPage();
                  setGlobalFilter(e.target.value);
                }}
                placeholder={searchPlaceholder}
                className={cn("pl-9", !compact && "h-10")}
              />
            </div>
          )}
          {filters.length > 0 && (
            <div
              className={cn(
                "grid gap-3",
                compact ? "grid-cols-2 sm:flex sm:shrink-0" : "grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))]",
              )}
            >
              {filters.map((f) => (
                <div key={f.columnId} className={cn("flex min-w-0 flex-col gap-1.5", compact && "sm:w-44")}>
                  <label htmlFor={`${tableId}-${f.columnId}`} className="text-xs font-medium text-muted-foreground">
                    {f.label}
                  </label>
                  <Select value={filterValue(f.columnId)} onValueChange={(v) => setFilter(f.columnId, v)}>
                    <SelectTrigger id={`${tableId}-${f.columnId}`} className="w-full">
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
            </div>
          )}
          </div>
          {activeChips.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-border pt-3">
              <span className="mr-1 text-xs text-muted-foreground">적용 중</span>
              {activeChips.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={c.clear}
                  aria-label={`${c.label} 조건 풀기`}
                  className="inline-flex h-7 items-center gap-1 rounded-full border border-brand-soft bg-selected pr-1.5 pl-2.5 text-xs font-medium text-brand transition-colors hover:border-brand/40"
                >
                  {c.label}
                  <X className="size-3.5 opacity-70" aria-hidden />
                </button>
              ))}
              <Button variant="ghost" size="sm" onClick={resetAll} className="ml-auto text-muted-foreground">
                <RotateCcw aria-hidden /> 조건 초기화
              </Button>
            </div>
          )}
        </section>
      )}

      {/* ② 결과 상자: 머리줄(건수·등록 버튼 / 행을 고르면 작업 줄) + 표 + 페이지 이동 */}
      <section aria-label="조회 결과" className="overflow-hidden rounded-lg border border-border bg-card">
        <div
          className={cn(
            "flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border px-4 py-2.5 transition-colors",
            actionBar ? "bg-selected" : "bg-card",
          )}
        >
          {actionBar ?? (
            <>
              {headerStart}
              {showCount && (
                <p className="flex items-baseline gap-2 text-sm" aria-live="polite">
                  <span>
                    {resultLabel} <strong className="tabular-nums" data-testid="result-count">{total}</strong>건
                  </span>
                  {selectionHint && rows.length > 0 && (
                    <span className="hidden text-xs text-muted-foreground md:inline">{selectionHint}</span>
                  )}
                </p>
              )}
              {toolbar && <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div>}
            </>
          )}
        </div>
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
                        className={cn("whitespace-nowrap", header.column.id === SELECT_COLUMN && SELECT_CELL)}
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
                      <EmptyState title={emptyMessage} action={emptyAction} />
                    )}
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((row) => (
                  <TableRow key={row.id} data-state={isRowSelected?.(row.original) ? "selected" : undefined}>
                    {row.getVisibleCells().map((cell) => (
                      <TableCell key={cell.id} className={cn(cell.column.id === SELECT_COLUMN && SELECT_CELL)}>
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
      </section>
    </div>
  );
}
