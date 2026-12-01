"use client";

/**
 * 회의내역 — 위원회 상세의 위원 명부 아래.
 * 연도(〈 2026년 〉)별로 그 해에 열린 회의를 보여 주고, 담당자·총괄은 등록·수정·삭제한다.
 * 회의명칭을 누르면 모든 내용을 읽기 전용 창으로 본다(열람만 가능한 사람도).
 */
import { CalendarDays, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { DataTable } from "@/components/data-table/data-table";
import type { DataColumn } from "@/components/data-table/data-table-features";
import { DANGER_BUTTON, SelectionBar } from "@/components/data-table/row-actions";
import { useRowSelection } from "@/components/data-table/selection";
import { ConfirmDialog } from "@/components/form/confirm-dialog";
import { FieldError, FormDialog } from "@/components/form/form-dialog";
import { FormField, SelectField } from "@/components/form/form-field";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  MEETING_METHOD_LABEL,
  MEETING_TYPE_LABEL,
  meetingsOfYear,
  meetingYearSummary,
  type MeetingMethodCode,
  type MeetingTypeCode,
} from "@/lib/rules/meeting-rules";
import { cn } from "@/lib/utils";
import { createMeeting, deleteMeeting, updateMeeting } from "./meeting-actions";

export type MeetingRow = {
  meetingId: string;
  name: string;
  /** YYYY-MM-DD */
  date: string;
  attendeeCnt: number | null;
  type: MeetingTypeCode;
  method: MeetingMethodCode;
  mainContent: string | null;
  place: string | null;
  remark: string | null;
};

const TYPE_OPTIONS = Object.entries(MEETING_TYPE_LABEL).map(([value, label]) => ({ value, label }));
const METHOD_OPTIONS = Object.entries(MEETING_METHOD_LABEL).map(([value, label]) => ({ value, label }));

/** 표 칸에서 긴 글을 한 줄로 줄이고, 마우스를 올리면 전체를 보여 준다 */
function Clip({ text, width = "max-w-56" }: { text: string | null; width?: string }) {
  if (!text) return <span className="text-muted-foreground">-</span>;
  return (
    <span className={cn("block truncate", width)} title={text}>
      {text}
    </span>
  );
}

export function Meetings({
  commId,
  rows,
  canEdit,
  thisYear,
}: {
  commId: string;
  rows: MeetingRow[];
  canEdit: boolean;
  /** 오늘(한국 시간) 기준 연도 — 처음 보여 줄 해 */
  thisYear: number;
}) {
  const [year, setYear] = useState(thisYear);
  const [editing, setEditing] = useState<MeetingRow | "new" | null>(null);
  const [viewing, setViewing] = useState<MeetingRow | null>(null);
  const [deleting, setDeleting] = useState<MeetingRow | null>(null);

  const yearRows = meetingsOfYear(rows, year);
  const byYear = meetingYearSummary(rows);
  const otherYears = Object.keys(byYear)
    .map(Number)
    .filter((y) => y !== year)
    .sort((a, b) => b - a);

  const { selected, clear, selectColumn, isRowSelected } = useRowSelection(yearRows, {
    getId: (r) => r.meetingId,
    getLabel: (r) => r.name,
  });
  const goYear = (y: number) => {
    clear();
    setYear(y);
  };

  const columns: DataColumn<MeetingRow>[] = [
    ...(canEdit ? [selectColumn] : []),
    {
      accessorKey: "name",
      header: "회의명칭",
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => setViewing(row.original)}
          className="max-w-64 truncate text-left font-medium underline-offset-4 hover:text-brand hover:underline"
          title="회의 내용 보기"
        >
          {row.original.name}
        </button>
      ),
    },
    { accessorKey: "date", header: "개최일", cell: ({ row }) => <span className="whitespace-nowrap tabular-nums">{row.original.date}</span> },
    {
      accessorKey: "attendeeCnt",
      header: "참석인원",
      cell: ({ row }) => (row.original.attendeeCnt === null ? <span className="text-muted-foreground">-</span> : `${row.original.attendeeCnt}명`),
    },
    { accessorKey: "type", header: "회의유형", cell: ({ row }) => MEETING_TYPE_LABEL[row.original.type] },
    { accessorKey: "method", header: "개최방식", cell: ({ row }) => MEETING_METHOD_LABEL[row.original.method] },
    { accessorKey: "mainContent", header: "주요내용", enableSorting: false, cell: ({ row }) => <Clip text={row.original.mainContent} width="max-w-72" /> },
    { accessorKey: "place", header: "장소", cell: ({ row }) => <Clip text={row.original.place} width="max-w-40" /> },
    { accessorKey: "remark", header: "비고", enableSorting: false, cell: ({ row }) => <Clip text={row.original.remark} width="max-w-40" /> },
  ];

  const current = editing === "new" ? null : editing;

  return (
    <>
      <DataTable
        columns={columns}
        data={yearRows}
        searchable={false}
        resultLabel="회의"
        headerStart={<YearSwitcher year={year} thisYear={thisYear} onChange={goYear} />}
        emptyMessage={`${year}년에 등록된 회의가 없습니다.`}
        emptyAction={
          otherYears.length > 0 ? (
            <div className="flex flex-wrap items-center justify-center gap-1.5 text-[13px] text-muted-foreground">
              회의가 있는 연도:
              {otherYears.slice(0, 6).map((y) => (
                <Button key={y} variant="outline" size="sm" onClick={() => goYear(y)}>
                  {y}년 <span className="text-muted-foreground">{byYear[y]}건</span>
                </Button>
              ))}
            </div>
          ) : undefined
        }
        {...(canEdit ? { selectionHint: "행을 선택하면 수정·삭제할 수 있습니다" } : {})}
        isRowSelected={isRowSelected}
        actionBar={
          canEdit && selected ? (
            <SelectionBar selectedLabel={`${selected.name} (${selected.date})`} onClear={clear} ariaLabel="선택한 회의 작업">
              <Button size="sm" variant="outline" onClick={() => setEditing(selected)}>
                <Pencil aria-hidden /> 수정
              </Button>
              <Button size="sm" variant="outline" onClick={() => setDeleting(selected)} className={DANGER_BUTTON}>
                <Trash2 aria-hidden /> 삭제
              </Button>
            </SelectionBar>
          ) : undefined
        }
        toolbar={
          canEdit ? (
            <Button onClick={() => setEditing("new")}>
              <Plus aria-hidden /> 회의 등록
            </Button>
          ) : undefined
        }
      />

      {canEdit && (
        <FormDialog<{ year: number }>
          open={editing !== null}
          onOpenChange={(o) => !o && setEditing(null)}
          title={current ? "회의 수정" : "회의 등록"}
          action={current ? updateMeeting : createMeeting}
          // 저장한 회의가 다른 해이면 그 해로 넘어가 바로 보이게
          onSuccess={(r) => r.data && r.data.year !== year && goYear(r.data.year)}
        >
          <MeetingFields commId={commId} current={current} defaultDate={year === thisYear ? undefined : `${year}-01-01`} />
        </FormDialog>
      )}

      {viewing && (
        <MeetingViewDialog
          row={viewing}
          onClose={() => setViewing(null)}
          onEdit={
            canEdit
              ? () => {
                  setEditing(viewing);
                  setViewing(null);
                }
              : undefined
          }
        />
      )}

      {deleting && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleting(null)}
          title="회의 삭제"
          description={
            <div className="flex flex-col gap-2">
              <p>
                <b>{deleting.name}</b> ({deleting.date}, {MEETING_TYPE_LABEL[deleting.type]})
              </p>
              <p className="rounded-md bg-danger-soft px-3 py-2 font-medium text-destructive">삭제하면 복구할 수 없습니다.</p>
            </div>
          }
          confirmLabel="삭제"
          destructive
          onConfirm={() => deleteMeeting(deleting.meetingId)}
          onSuccess={clear}
        />
      )}
    </>
  );
}

/** 〈 2026년 〉 — 이전·다음 해로 넘기기, 다른 해를 보고 있으면 "올해"로 돌아가기 */
function YearSwitcher({ year, thisYear, onChange }: { year: number; thisYear: number; onChange: (y: number) => void }) {
  return (
    <div className="flex items-center gap-1" role="group" aria-label="연도 선택">
      <Button variant="outline" size="icon-sm" onClick={() => onChange(year - 1)} aria-label={`이전 연도 (${year - 1}년)`}>
        <ChevronLeft aria-hidden />
      </Button>
      <span className="min-w-20 text-center text-base font-semibold tabular-nums" aria-live="polite">
        {year}년
      </span>
      <Button variant="outline" size="icon-sm" onClick={() => onChange(year + 1)} aria-label={`다음 연도 (${year + 1}년)`}>
        <ChevronRight aria-hidden />
      </Button>
      {year !== thisYear && (
        <Button variant="ghost" size="sm" onClick={() => onChange(thisYear)} className="text-muted-foreground">
          <CalendarDays aria-hidden /> 올해
        </Button>
      )}
      <span className="mx-2 hidden h-5 w-px bg-border sm:block" aria-hidden />
    </div>
  );
}

const TEXTAREA =
  "w-full rounded-md border border-input bg-card px-3 py-2 text-sm shadow-xs outline-none transition-[border-color,box-shadow] hover:border-brand-accent/60 focus-visible:border-brand-accent focus-visible:ring-3 focus-visible:ring-brand-accent/20";

/** 회의 입력칸 — 필수: 회의명칭·개최 연월일·회의유형·개최방식 */
function MeetingFields({ commId, current, defaultDate }: { commId: string; current: MeetingRow | null; defaultDate?: string }) {
  return (
    <>
      <input type="hidden" name="comm_id" value={commId} />
      {current && <input type="hidden" name="meeting_id" value={current.meetingId} />}
      <p className="text-xs text-muted-foreground">
        <span className="text-destructive">*</span> 표시는 필수 입력입니다.
      </p>
      <FormField name="meeting_name" label="회의명칭" required>
        <Input id="meeting_name" name="meeting_name" defaultValue={current?.name} placeholder="예: 2026년 제1차 정기회의" maxLength={100} autoFocus />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField name="meeting_date" label="개최 연월일" required>
          <Input id="meeting_date" name="meeting_date" type="date" defaultValue={current?.date ?? defaultDate} />
        </FormField>
        <FormField name="attendee_cnt" label="참석인원 (명)">
          <Input
            id="attendee_cnt"
            name="attendee_cnt"
            type="number"
            inputMode="numeric"
            min={0}
            defaultValue={current?.attendeeCnt ?? ""}
          />
        </FormField>
        <FormField name="meeting_type" label="회의유형" required>
          <SelectField name="meeting_type" defaultValue={current?.type} options={TYPE_OPTIONS} placeholder="회의유형 선택" />
        </FormField>
        <FormField name="meeting_method" label="개최방식" required>
          <SelectField name="meeting_method" defaultValue={current?.method} options={METHOD_OPTIONS} placeholder="개최방식 선택" />
        </FormField>
      </div>
      <FormField name="place" label="장소">
        <Input id="place" name="place" defaultValue={current?.place ?? ""} placeholder="예: 시청 소회의실" maxLength={100} />
      </FormField>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="main_content">주요내용</Label>
        <textarea
          id="main_content"
          name="main_content"
          rows={4}
          maxLength={2000}
          defaultValue={current?.mainContent ?? ""}
          className={TEXTAREA}
          placeholder="안건, 의결 사항 등"
        />
        <FieldError name="main_content" />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="remark">비고</Label>
        <textarea id="remark" name="remark" rows={2} maxLength={500} defaultValue={current?.remark ?? ""} className={TEXTAREA} />
        <FieldError name="remark" />
      </div>
    </>
  );
}

/** 회의 내용 보기 (읽기 전용) */
function MeetingViewDialog({ row, onClose, onEdit }: { row: MeetingRow; onClose: () => void; onEdit?: () => void }) {
  const items: [string, string][] = [
    ["개최 연월일", row.date],
    ["회의유형", MEETING_TYPE_LABEL[row.type]],
    ["개최방식", MEETING_METHOD_LABEL[row.method]],
    ["참석인원", row.attendeeCnt === null ? "-" : `${row.attendeeCnt}명`],
    ["장소", row.place ?? "-"],
  ];
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{row.name}</DialogTitle>
          <DialogDescription>회의 내용</DialogDescription>
        </DialogHeader>
        <dl className="grid grid-cols-2 gap-x-4 gap-y-3 rounded-lg border border-border bg-card p-4 text-sm sm:grid-cols-3">
          {items.map(([k, v]) => (
            <div key={k} className="flex flex-col gap-0.5">
              <dt className="text-xs text-muted-foreground">{k}</dt>
              <dd className="tabular-nums">{v}</dd>
            </div>
          ))}
        </dl>
        <section className="flex flex-col gap-1">
          <h3 className="text-xs text-muted-foreground">주요내용</h3>
          <p className="max-h-60 overflow-auto text-sm whitespace-pre-wrap">{row.mainContent ?? "-"}</p>
        </section>
        <section className="flex flex-col gap-1">
          <h3 className="text-xs text-muted-foreground">비고</h3>
          <p className="text-sm whitespace-pre-wrap">{row.remark ?? "-"}</p>
        </section>
        <DialogFooter>
          {onEdit && (
            <Button variant="outline" onClick={onEdit}>
              <Pencil aria-hidden /> 수정
            </Button>
          )}
          <Button onClick={onClose}>닫기</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
