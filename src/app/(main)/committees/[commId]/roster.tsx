"use client";

/** 위원 명부 — 재임/해촉, 소속직위, 위원회 내 직위, 위촉유형·구분, 위촉일, 만료 예정일, D-day, 연임횟수 */
import { Archive, ArrowRightLeft, Briefcase, CalendarCheck, RefreshCw, Trash2, UserMinus, UserPen } from "lucide-react";
import { useState } from "react";
import { DupWarningIcon, type DupWarningInfo } from "@/components/dup-warning-icon";
import { DataTable } from "@/components/data-table/data-table";
import type { DataColumn } from "@/components/data-table/data-table-features";
import { DANGER_BUTTON, RowCheckbox, SelectionBar, WithReason } from "@/components/data-table/row-actions";
import { DeleteChoiceDialog } from "@/components/form/delete-choice-dialog";
import { FormDialog } from "@/components/form/form-dialog";
import { FormField, SelectField } from "@/components/form/form-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatDate, nextTermDates, parseDate } from "@/lib/rules/term";
import { reappointBlock } from "@/lib/rules/term-mode-rules";
import { cn } from "@/lib/utils";
import {
  changeAffiliation,
  changeApposition,
  deleteAppoint,
  dismissAppoint,
  dismissByMeeting,
  reappoint,
} from "./appoint-actions";
import { NewAppointDialog, PositionPicker } from "./new-appoint-dialog";
import { updatePerson, type PersonHit } from "./person-actions";
import { PersonFields, type PersonValues } from "./person-fields";

type Option = { value: string; label: string };

export type RosterOptions = {
  commId: string;
  commActive: boolean;
  /** 위원회 임기 방식 */
  termMode: "FIXED" | "NONE" | "PER_MEETING";
  /** 고정 임기일 때만 (그 밖에는 null) */
  termYr: number | null;
  reappointNum: number | null;
  /** 회의별 위촉: 고를 수 있는 회의(최근 순)와 그 회의로 위촉되어 재임 중인 인원 */
  meetings: MeetingOption[];
  memberCap: number;
  /** 오늘 (YYYY-MM-DD, 한국 시간) */
  today: string;
  apposOptions: Option[];
};

export type MeetingOption = {
  id: string;
  /** "2026-05-10 · 제1차 정기회의" */
  label: string;
  /** 회의일 YYYY-MM-DD */
  date: string;
  /** 이 회의로 위촉되어 재임 중인 위원 수 */
  activeCount: number;
  /** 그 위원들의 가장 늦은 심의 종료일(만료 예정일) — 일괄 해촉일 기본값 */
  endDue: string | null;
};

export type RosterRow = {
  appointId: string;
  personId: string;
  name: string;
  genderLabel: string;
  birthYear: string;
  isPublic: boolean;
  posId: string;
  posLabel: string;
  apposId: string;
  apposName: string;
  type: "EX_OFFICIO" | "APPOINTED";
  typeLabel: string;
  kindLabel: string;
  start: string;
  expireDue: string | null;
  end: string | null;
  endReasonLabel: string | null;
  active: boolean;
  /** 필터용: Y 재임 중 / N 해촉 */
  activeValue: "Y" | "N";
  dday: number | null;
  reappointCount: number;
  /** 삭제(잘못 입력) 가능 — 같은 위원회·같은 인물의 가장 최근 건 (편집 권한이 있을 때만 true) */
  canDelete: boolean;
  /** 삭제하면 바로 앞 건(연임·직위변경 전)을 재임 중으로 되돌리는지 */
  restoresPrev: boolean;
  /** 중복위촉 요약 (위촉직 4개 이상이면 경고 아이콘) */
  dup?: DupWarningInfo;
  /** 편집 권한이 있을 때만 채운다 */
  person?: PersonHit;
  personEdit?: PersonValues;
};

function DdayBadge({ dday }: { dday: number | null }) {
  if (dday === null) return <span className="text-muted-foreground">-</span>;
  const label = dday > 0 ? `D-${dday}` : dday === 0 ? "D-day" : `만료 +${-dday}일`;
  // 임기만료 강조: 7일 이내·지남 빨강, 30일 이내 주황, 60일 이내 인디고, 그 밖은 흐린 글자 (홈 알림과 같은 기준)
  const tone =
    dday <= 7
      ? "bg-danger-soft text-destructive font-semibold"
      : dday <= 30
        ? "bg-warning-soft text-warning font-medium"
        : dday <= 60
          ? "bg-info-soft text-brand-accent"
          : "text-muted-foreground";
  return <span className={cn("inline-flex rounded-[5px] px-1.5 py-0.5 text-xs tabular-nums", tone)}>{label}</span>;
}

type Dialog =
  | { kind: "new" }
  | { kind: "meetingDismiss" }
  | { kind: "dismiss" | "reappoint" | "appos" | "pos" | "person" | "delete"; row: RosterRow }
  | null;

export function Roster({
  rows,
  canEdit,
  options,
  termMode,
}: {
  rows: RosterRow[];
  canEdit: boolean;
  options: RosterOptions | null;
  /** 위원회 임기 방식 (열람만 하는 사람에게도 칸 표시가 달라진다) */
  termMode: RosterOptions["termMode"];
}) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const close = (o: boolean) => !o && setDialog(null);
  /**
   * 체크박스로 고른 위촉 건 (한 번에 하나) — 명부 위 버튼이 이 건에 동작한다.
   * 해촉·연임·직위변경으로 재임 상태가 바뀌거나 건이 지워지면 선택을 푼다(다른 건이 된 것이므로).
   */
  const [picked, setPicked] = useState<{ id: string; active: boolean } | null>(null);
  const selected = rows.find((r) => r.appointId === picked?.id && r.active === picked.active) ?? null;

  const columns: DataColumn<RosterRow>[] = [
    ...(canEdit
      ? [
          {
            id: "select",
            header: () => <span className="sr-only">선택</span>,
            enableSorting: false,
            enableGlobalFilter: false,
            cell: ({ row }) => {
              const r = row.original;
              return (
                <RowCheckbox
                  label={r.name}
                  checked={selected?.appointId === r.appointId}
                  onChange={(on) => setPicked(on ? { id: r.appointId, active: r.active } : null)}
                />
              );
            },
          } satisfies DataColumn<RosterRow>,
        ]
      : []),
    {
      accessorKey: "name",
      header: "성명",
      cell: ({ row }) => (
        <div>
          <div className="flex items-center gap-1 font-medium">
            {row.original.name}
            <DupWarningIcon info={row.original.dup} />
          </div>
          <div className="text-xs text-muted-foreground">
            {row.original.genderLabel} · {row.original.birthYear}년생{row.original.isPublic ? " · 공무원" : ""}
          </div>
        </div>
      ),
    },
    { accessorKey: "posLabel", header: "소속직위" },
    { accessorKey: "apposName", header: "위원회 내 직위" },
    {
      accessorKey: "typeLabel",
      header: "위촉유형",
      cell: ({ row }) => (
        <span>
          {row.original.typeLabel}
          <span className="ml-1 text-xs text-muted-foreground">({row.original.kindLabel})</span>
        </span>
      ),
    },
    { accessorKey: "start", header: "위촉일" },
    {
      accessorKey: "expireDue",
      header: termMode === "PER_MEETING" ? "심의 종료일" : "만료 예정일",
      cell: ({ row }) =>
        row.original.active ? (
          (row.original.expireDue ??
            (termMode === "NONE" && row.original.type === "APPOINTED" ? (
              <span className="text-muted-foreground">임기 없음</span>
            ) : (
              "-"
            )))
        ) : (
          <span className="text-muted-foreground">
            {row.original.end} 해촉{row.original.endReasonLabel ? `(${row.original.endReasonLabel})` : ""}
          </span>
        ),
    },
    {
      accessorKey: "dday",
      header: "D-day",
      cell: ({ row }) => (row.original.active ? <DdayBadge dday={row.original.dday} /> : null),
    },
    {
      accessorKey: "reappointCount",
      header: "연임",
      // 연임은 고정 임기 위원회의 위촉직만
      cell: ({ row }) => (termMode === "FIXED" && row.original.type === "APPOINTED" ? `${row.original.reappointCount}회` : "-"),
    },
    {
      accessorKey: "activeValue",
      header: "상태",
      filterFn: "equalsString",
      cell: ({ row }) =>
        row.original.active ? (
          <Badge variant="secondary">재임</Badge>
        ) : (
          <Badge variant="outline" className="text-muted-foreground">
            해촉
          </Badge>
        ),
    },
  ];

  return (
    <>
      <DataTable
        columns={columns}
        data={rows}
        searchPlaceholder="성명·소속직위 검색"
        filters={[
          {
            columnId: "activeValue",
            label: "상태",
            options: [
              { value: "Y", label: "재임 중" },
              { value: "N", label: "해촉" },
            ],
            defaultValue: "Y",
          },
        ]}
        emptyMessage="위원이 없습니다."
        isRowSelected={(r) => r.appointId === selected?.appointId}
        {...(canEdit ? { selectionHint: "행을 선택하면 작업 버튼이 나타납니다" } : {})}
        actionBar={
          canEdit && selected ? (
            <RosterActions
              termMode={termMode}
              selected={selected}
              onClear={() => setPicked(null)}
              onOpen={(kind, row) => setDialog({ kind, row })}
            />
          ) : undefined
        }
        toolbar={
          canEdit && options?.commActive ? (
            <>
              {options.termMode === "PER_MEETING" && (
                <WithReason
                  reason={options.meetings.some((m) => m.activeCount > 0) ? null : "회의로 위촉되어 재임 중인 위원이 없습니다"}
                >
                  <Button
                    variant="outline"
                    disabled={!options.meetings.some((m) => m.activeCount > 0)}
                    onClick={() => setDialog({ kind: "meetingDismiss" })}
                  >
                    <CalendarCheck aria-hidden /> 회의 종료 해촉
                  </Button>
                </WithReason>
              )}
              <Button onClick={() => setDialog({ kind: "new" })}>신규 위촉</Button>
            </>
          ) : undefined
        }
      />

      {options && (
        <>
          <NewAppointDialog open={dialog?.kind === "new"} onOpenChange={close} options={options} />
          {dialog?.kind === "meetingDismiss" && (
            <MeetingDismissDialog meetings={options.meetings.filter((m) => m.activeCount > 0)} onOpenChange={close} />
          )}
          {dialog && dialog.kind === "dismiss" && <DismissDialog row={dialog.row} today={options.today} onOpenChange={close} />}
          {dialog && dialog.kind === "reappoint" && (
            <ReappointDialog row={dialog.row} options={options} onOpenChange={close} />
          )}
          {dialog && dialog.kind === "appos" && (
            <ApposDialog row={dialog.row} options={options} onOpenChange={close} />
          )}
          {dialog && dialog.kind === "pos" && <AffiliationDialog row={dialog.row} onOpenChange={close} />}
          {dialog && dialog.kind === "person" && <PersonEditDialog row={dialog.row} onOpenChange={close} />}
          {dialog && dialog.kind === "delete" && (
            <DeleteAppointDialog
              row={dialog.row}
              onOpenChange={close}
              onDismiss={() => setDialog({ kind: "dismiss", row: dialog.row })}
            />
          )}
        </>
      )}
    </>
  );
}

type RowDialogKind = "dismiss" | "reappoint" | "appos" | "pos" | "person" | "delete";

/**
 * 명부 위 작업 버튼 — 체크박스로 고른 위촉 건에 동작한다.
 * 고른 건이 없거나 그 건에 할 수 없는 작업이면 흐리게 두고, 마우스를 올리면 이유를 알려 준다.
 */
function RosterActions({
  termMode,
  selected: r,
  onClear,
  onOpen,
}: {
  termMode: RosterOptions["termMode"];
  selected: RosterRow;
  onClear: () => void;
  onOpen: (kind: RowDialogKind, row: RosterRow) => void;
}) {
  const ended = r && !r.active ? "이미 해촉된 건입니다" : null;
  const reasons: Record<RowDialogKind, string | null> = {
    reappoint:
      ended ??
      reappointBlock(termMode) ??
      (r && r.type !== "APPOINTED" ? "당연직은 연임하지 않습니다" : r && !r.expireDue ? "만료 예정일이 없습니다" : null),
    appos: ended,
    pos: ended,
    person: r && !r.personEdit ? "다른 담당자 위원회에도 위촉된 인물이라 수정할 수 없습니다" : null,
    dismiss: ended,
    delete: r && !r.canDelete ? "가장 최근 위촉 건만 지울 수 있습니다" : null,
  };
  const btn = (kind: RowDialogKind, icon: React.ReactNode, label: string, danger = false) => {
    const blocked = r === null || reasons[kind] !== null;
    return (
      <WithReason reason={r ? reasons[kind] : null}>
        <Button
          size="sm"
          variant="outline"
          disabled={blocked}
          onClick={() => r && onOpen(kind, r)}
          className={cn(danger && !blocked && DANGER_BUTTON)}
        >
          {icon} {label}
        </Button>
      </WithReason>
    );
  };
  return (
    <SelectionBar
      selectedLabel={`${r.name} (${r.apposName}, ${r.start} 위촉${r.active ? "" : " · 해촉"})`}
      onClear={onClear}
      ariaLabel="선택한 위원 작업"
    >
      {btn("reappoint", <RefreshCw aria-hidden />, "연임")}
      {btn("appos", <ArrowRightLeft aria-hidden />, "위원회 직위 변경")}
      {btn("pos", <Briefcase aria-hidden />, "소속직위 변경")}
      {btn("person", <UserPen aria-hidden />, "인물 수정")}
      <span className="mx-1 h-5 w-px bg-border" aria-hidden />
      {btn("dismiss", <UserMinus aria-hidden />, "해촉", true)}
      {btn("delete", <Trash2 aria-hidden />, "삭제", true)}
    </SelectionBar>
  );
}

/**
 * 회의 종료 일괄 해촉 (회의별 위촉 위원회) — 고른 회의로 위촉된 재임 중 위원을 한꺼번에 해촉한다.
 * 해촉일 기본값은 그 위원들의 심의 종료일(가장 늦은 날), 사유는 임기만료.
 */
function MeetingDismissDialog({ meetings, onOpenChange }: { meetings: MeetingOption[]; onOpenChange: (o: boolean) => void }) {
  const [meetingId, setMeetingId] = useState(meetings[0]?.id ?? "");
  const picked = meetings.find((m) => m.id === meetingId);
  const [endDate, setEndDate] = useState(meetings[0]?.endDue ?? meetings[0]?.date ?? "");
  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title="회의 종료 해촉"
      description="안건 심의가 끝난 회의로 위촉된 위원을 한꺼번에 해촉합니다. 사유는 '임기만료'로 남습니다."
      action={dismissByMeeting}
      submitLabel={picked ? `${picked.activeCount}명 해촉` : "해촉"}
    >
      <FormField name="meeting_id" label="회의" required>
        <SelectField
          name="meeting_id"
          value={meetingId}
          onValueChange={(v) => {
            setMeetingId(v);
            const m = meetings.find((x) => x.id === v);
            if (m) setEndDate(m.endDue ?? m.date);
          }}
          options={meetings.map((m) => ({ value: m.id, label: `${m.label} — 재임 ${m.activeCount}명` }))}
        />
      </FormField>
      <FormField name="appoint_end" label="해촉일 (심의 종료일)" hint="기본값은 위촉할 때 넣은 심의 종료일입니다." required>
        <Input id="appoint_end" name="appoint_end" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
      </FormField>
    </FormDialog>
  );
}

function DismissDialog({ row, today, onOpenChange }: { row: RosterRow; today: string; onOpenChange: (o: boolean) => void }) {
  return (
    <FormDialog open onOpenChange={onOpenChange} title={`해촉 — ${row.name}`} action={dismissAppoint} submitLabel="해촉">
      <input type="hidden" name="appoint_id" value={row.appointId} />
      <p className="text-sm text-muted-foreground">
        위촉일 {row.start}
        {row.expireDue ? ` · 만료 예정일 ${row.expireDue}` : ""}. 위촉 기록은 지워지지 않고 &quot;해촉&quot;으로 남습니다.
      </p>
      <FormField name="appoint_end" label="해촉일">
        <Input id="appoint_end" name="appoint_end" type="date" defaultValue={today} required />
      </FormField>
      <FormField name="end_reason" label="사유">
        <SelectField
          name="end_reason"
          defaultValue="RESIGNED"
          options={[
            { value: "EXPIRED", label: "임기만료" },
            { value: "RESIGNED", label: "사임" },
            { value: "DISMISSED", label: "해촉" },
            { value: "ETC", label: "기타" },
          ]}
        />
      </FormField>
    </FormDialog>
  );
}

function ReappointDialog({
  row,
  options,
  onOpenChange,
}: {
  row: RosterRow;
  options: RosterOptions;
  onOpenChange: (o: boolean) => void;
}) {
  const next = row.expireDue && options.termYr ? nextTermDates(parseDate(row.expireDue), options.termYr) : null;
  return (
    <FormDialog open onOpenChange={onOpenChange} title={`연임 — ${row.name}`} action={reappoint} submitLabel="연임">
      <input type="hidden" name="appoint_id" value={row.appointId} />
      <dl className="grid grid-cols-[8rem_1fr] gap-y-1 text-sm">
        <dt className="text-muted-foreground">현재 임기</dt>
        <dd>
          {row.start} ~ {row.expireDue}
        </dd>
        <dt className="text-muted-foreground">새 임기</dt>
        <dd className="font-medium">
          {next && "start" in next ? `${formatDate(next.start)} ~ ${formatDate(next.expireDue)}` : "-"}
        </dd>
        <dt className="text-muted-foreground">연임횟수</dt>
        <dd>
          지금까지 {row.reappointCount}회 → 이번이 {row.reappointCount + 1}회째 ({options.reappointNum === null ? "연임 제한 없음" : `가능 ${options.reappointNum}회`})
        </dd>
      </dl>
      <p className="text-sm text-muted-foreground">
        현재 건은 만료 예정일에 &quot;임기만료&quot;로 끝나고, 다음 날부터 새 임기가 시작됩니다.
      </p>
    </FormDialog>
  );
}

function ApposDialog({
  row,
  options,
  onOpenChange,
}: {
  row: RosterRow;
  options: RosterOptions;
  onOpenChange: (o: boolean) => void;
}) {
  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={`위원회 내 직위 변경 — ${row.name}`}
      description={`지금: ${row.apposName}`}
      action={changeApposition}
      submitLabel="변경"
    >
      <input type="hidden" name="appoint_id" value={row.appointId} />
      <FormField name="appos_id" label="새 직위">
        <SelectField
          name="appos_id"
          options={options.apposOptions.filter((o) => o.value !== row.apposId)}
          placeholder="직위 선택"
        />
      </FormField>
      <FormField
        name="change_date"
        label="변경일"
        hint={`이전 건은 변경일 전날 끝나고, 새 건은 남은 임기${row.expireDue ? `(${row.expireDue}까지)` : ""}를 이어받습니다.`}
      >
        <Input id="change_date" name="change_date" type="date" defaultValue={options.today} required />
      </FormField>
    </FormDialog>
  );
}

function AffiliationDialog({ row, onOpenChange }: { row: RosterRow; onOpenChange: (o: boolean) => void }) {
  const [person, setPerson] = useState<PersonHit | undefined>(row.person);
  const [posId, setPosId] = useState("");
  if (!person) return null;
  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={`소속직위 변경 — ${row.name}`}
      description={`지금: ${row.posLabel}. 이 위원회의 표시만 바뀌고, 다른 위원회의 표시는 그대로입니다.`}
      action={changeAffiliation}
      submitLabel="변경"
    >
      <input type="hidden" name="appoint_id" value={row.appointId} />
      <input type="hidden" name="pos_id" value={posId} />
      <PositionPicker
        person={person}
        value={posId}
        onChange={setPosId}
        onPersonUpdated={setPerson}
        exclude={row.posId}
      />
    </FormDialog>
  );
}

function PersonEditDialog({ row, onOpenChange }: { row: RosterRow; onOpenChange: (o: boolean) => void }) {
  return (
    <FormDialog
      open
      onOpenChange={onOpenChange}
      title={`인물 수정 — ${row.name}`}
      description="인물 정보는 모든 위원회가 함께 씁니다."
      action={updatePerson}
    >
      <input type="hidden" name="person_id" value={row.personId} />
      <PersonFields current={row.personEdit} />
    </FormDialog>
  );
}

/**
 * 위촉 건 삭제 — 2단계 확인.
 * 먼저 잘못 입력인지 해촉할 상황인지 묻고(해촉이면 해촉 창으로), 잘못 입력이면 복구 불가 경고 후 삭제.
 */
function DeleteAppointDialog({
  row,
  onOpenChange,
  onDismiss,
}: {
  row: RosterRow;
  onOpenChange: (o: boolean) => void;
  onDismiss: () => void;
}) {
  return (
    <DeleteChoiceDialog
      open
      onOpenChange={onOpenChange}
      title={`위원 삭제 — ${row.name}`}
      target={
        <>
          <b>{row.name}</b> 님의 {row.apposName} 위촉 건 ({row.start}, {row.kindLabel})
        </>
      }
      wrongHint="입력 실수로 생긴 기록을 아예 없앱니다."
      alternative={
        row.active
          ? {
              label: "해촉하려고 합니다",
              hint: "임기만료·사임·해임 등 실제로 그만둔 경우 (기록은 남습니다)",
              icon: UserMinus,
              onSelect: onDismiss,
            }
          : {
              label: "실제로 있었던 기록입니다",
              hint: "이미 해촉된 기록이므로 지우지 않고 그대로 둡니다",
              icon: Archive,
              onSelect: () => {},
            }
      }
      warning={
        row.restoresPrev ? <p>이 건을 만들기 전의 위촉 건이 다시 &lsquo;재임 중&rsquo;으로 돌아갑니다.</p> : undefined
      }
      onConfirm={() => deleteAppoint(row.appointId)}
    />
  );
}

