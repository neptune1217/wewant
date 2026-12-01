"use client";

import { Archive, Ban, Check, Pencil, RotateCcw, Trash2, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { AccessStatusBadge } from "@/components/access-status-badge";
import { DataTable } from "@/components/data-table/data-table";
import type { DataColumn } from "@/components/data-table/data-table-features";
import { DANGER_BUTTON, RowCheckbox, SelectionBar, SUCCESS_BUTTON, WithReason } from "@/components/data-table/row-actions";
import { ConfirmDialog } from "@/components/form/confirm-dialog";
import { DeleteChoiceDialog } from "@/components/form/delete-choice-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { AccessStatusKind } from "@/lib/rules/access-rules";
import type { CommStatus } from "@/lib/rules/comm-rules";
import { cn } from "@/lib/utils";
import { deleteComm, setCommActive } from "./actions";
import { ApproveDialog, RejectDialog } from "./approval-dialogs";
import { CommFormDialog, type CommEditPayload, type CommFormOptions, type Option } from "./comm-form";
import { CommStatusBadge } from "./comm-status-badge";

export type CommRow = {
  id: string;
  name: string;
  deptId: string;
  deptLabel: string;
  mngName: string;
  /** 내가 담당자인가 (필터용) */
  mine: "Y" | "N";
  instBasis: string;
  instBasisLabel: string;
  instType: string;
  instTypeLabel: string;
  opType: string;
  opTypeLabel: string;
  /** "현원 / 정원" */
  capacity: string;
  /** 범위 정원인데 현원이 최소보다 적음 */
  underCapacity: boolean;
  status: CommStatus;
  active: boolean;
  canView: boolean;
  /** 본인의 열람 요청 상태 (담당자·총괄이 아닌 위원회만) */
  accessKind: AccessStatusKind;
  accessUntil: string | null;
  canEdit: boolean;
  /** 위촉 기록(해촉 포함)이 없어 잘못 입력으로 삭제할 수 있다 (편집 권한이 있을 때만 true) */
  canDelete: boolean;
  edit?: CommEditPayload;
  currentLabels?: { dept?: string; manager?: string };
};

const STATUS_OPTIONS = [
  { value: "ACTIVE", label: "운영 중" },
  { value: "PENDING", label: "승인 대기" },
  { value: "REJECTED", label: "반려" },
  { value: "INACTIVE", label: "비활성" },
];

export function CommitteesTable({
  rows,
  isAdmin,
  deptFilterOptions,
  formOptions,
}: {
  rows: CommRow[];
  isAdmin: boolean;
  deptFilterOptions: Option[];
  formOptions: CommFormOptions;
}) {
  /** 체크박스로 고른 위원회 (한 번에 하나) — 목록 위 버튼이 이 위원회에 동작한다 */
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = rows.find((r) => r.id === selectedId && r.canEdit) ?? null;
  const [editing, setEditing] = useState<CommRow | "new" | null>(null);
  const [toggling, setToggling] = useState<CommRow | null>(null);
  const [approving, setApproving] = useState<CommRow | null>(null);
  const [rejecting, setRejecting] = useState<CommRow | null>(null);
  const [deleting, setDeleting] = useState<CommRow | null>(null);

  const columns: DataColumn<CommRow>[] = [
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
            checked={selectedId === r.id}
            disabled={!r.canEdit}
            disabledReason="담당자만 선택할 수 있습니다"
            onChange={(on) => setSelectedId(on ? r.id : null)}
          />
        );
      },
    },
    {
      accessorKey: "name",
      header: "위원회명",
      cell: ({ row }) => {
        const r = row.original;
        return (
          <span className="inline-flex items-center gap-1.5">
            {/* 열람 권한이 없어도 상세 화면에서 열람 요청을 할 수 있도록 항상 링크 */}
            <Link
              href={`/committees/${r.id}`}
              className={cn("underline-offset-4 hover:underline", r.canView && "font-medium")}
            >
              {r.name}
            </Link>
            {r.mine === "Y" && <Badge variant="outline">내 담당</Badge>}
            {!r.canEdit && <AccessStatusBadge kind={r.accessKind} viewUntil={r.accessUntil} />}
          </span>
        );
      },
    },
    { accessorKey: "deptId", header: "소관부서", filterFn: "equalsString", cell: ({ row }) => row.original.deptLabel },
    { accessorKey: "mngName", header: "담당자" },
    { accessorKey: "instBasis", header: "설치근거", filterFn: "equalsString", cell: ({ row }) => row.original.instBasisLabel },
    { accessorKey: "instType", header: "설치유형", filterFn: "equalsString", cell: ({ row }) => row.original.instTypeLabel },
    { accessorKey: "opType", header: "운영형태", filterFn: "equalsString", cell: ({ row }) => row.original.opTypeLabel },
    {
      accessorKey: "capacity",
      header: "현원/정원",
      enableSorting: false,
      cell: ({ row }) => (
        <span className="inline-flex items-center gap-1.5 tabular-nums">
          {row.original.capacity}
          {row.original.underCapacity && <Badge variant="warning">미달</Badge>}
        </span>
      ),
    },
    { accessorKey: "mine", header: "담당", filterFn: "equalsString", enableSorting: false, enableGlobalFilter: false },
    {
      accessorKey: "status",
      header: "상태",
      filterFn: "equalsString",
      cell: ({ row }) => <CommStatusBadge status={row.original.status} />,
    },
  ];

  const current = editing === "new" ? null : editing;

  return (
    <>
      <DataTable
        columns={columns}
        data={rows}
        searchPlaceholder="위원회명·부서·담당자 검색"
        hiddenColumns={["mine"]}
        filters={[
          { columnId: "deptId", label: "소관부서", options: deptFilterOptions },
          {
            columnId: "instBasis",
            label: "설치근거",
            options: [
              { value: "LAW", label: "법령" },
              { value: "ORDINANCE", label: "조례" },
              { value: "RULE", label: "규칙" },
              { value: "DIRECTIVE", label: "훈령" },
              { value: "ETC", label: "기타" },
            ],
          },
          {
            columnId: "instType",
            label: "설치유형",
            options: [
              { value: "MANDATORY", label: "강행" },
              { value: "OPTIONAL", label: "임의" },
            ],
          },
          {
            columnId: "opType",
            label: "운영형태",
            options: [
              { value: "STANDING", label: "상설" },
              { value: "NON_STANDING", label: "비상설" },
            ],
          },
          {
            columnId: "mine",
            label: "담당",
            options: [
              { value: "Y", label: "내 담당" },
              { value: "N", label: "다른 담당" },
            ],
            // 부서 계정은 본인 담당 위원회부터 보이게
            defaultValue: isAdmin ? undefined : "Y",
          },
          { columnId: "status", label: "상태", options: STATUS_OPTIONS },
        ]}
        isRowSelected={(r) => r.id === selectedId}
        selectionHint="행을 선택하면 작업 버튼이 나타납니다"
        actionBar={
          selected && (
          <SelectionActions
            onClear={() => setSelectedId(null)}
            selected={selected}
            isAdmin={isAdmin}
            onEdit={setEditing}
            onToggle={setToggling}
            onApprove={setApproving}
            onReject={setRejecting}
            onDelete={setDeleting}
          />
          )
        }
        toolbar={<Button onClick={() => setEditing("new")}>위원회 등록</Button>}
      />

      <CommFormDialog
        open={editing !== null}
        onOpenChange={(o) => !o && setEditing(null)}
        current={current?.edit ?? null}
        currentLabels={current?.currentLabels}
        options={formOptions}
      />

      {toggling && (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setToggling(null)}
          title={toggling.active ? "위원회 비활성화" : "위원회 다시 활성화"}
          description={
            toggling.active ? (
              <>
                <p>
                  <b>{toggling.name}</b>을(를) 비활성화(폐지)합니다. 통계와 중복위촉 집계에서 빠집니다.
                </p>
                <p className="mt-2">현원/정원: {toggling.capacity}. 재임 중인 위원의 위촉 기록은 그대로 남습니다.</p>
              </>
            ) : (
              <p>
                <b>{toggling.name}</b>을(를) 다시 활성화합니다.
              </p>
            )
          }
          confirmLabel={toggling.active ? "비활성화" : "활성화"}
          destructive={toggling.active}
          onConfirm={() => setCommActive(toggling.id, !toggling.active)}
        />
      )}

      {deleting && (
        <DeleteChoiceDialog
          open
          onOpenChange={(o) => !o && setDeleting(null)}
          title={`위원회 삭제 — ${deleting.name}`}
          target={
            <>
              <b>{deleting.name}</b> ({deleting.deptLabel})
            </>
          }
          wrongHint="잘못 등록한 위원회를 아예 없앱니다."
          alternative={
            deleting.active
              ? {
                  label: "폐지된 위원회입니다",
                  hint: "실제로 운영되다 없어진 경우 — 비활성화로 기록을 남깁니다",
                  icon: Ban,
                  onSelect: () => setToggling(deleting),
                }
              : {
                  label: "실제로 있었던 위원회입니다",
                  hint: "이미 비활성화되어 있으므로 지우지 않고 그대로 둡니다",
                  icon: Archive,
                  onSelect: () => {},
                }
          }
          onConfirm={() => deleteComm(deleting.id)}
          onSuccess={() => setSelectedId(null)}
        />
      )}

      {approving && <ApproveDialog target={approving} onClose={() => setApproving(null)} />}
      {rejecting && <RejectDialog target={rejecting} onClose={() => setRejecting(null)} />}
    </>
  );
}

/**
 * 목록 위 작업 버튼 — 체크박스로 고른 위원회에 동작한다.
 * 고른 위원회가 없으면 흐리게, 활성/비활성 버튼은 고른 위원회 상태에 따라 글자·색이 바뀐다.
 */
function SelectionActions({
  onClear,
  selected,
  isAdmin,
  onEdit,
  onToggle,
  onApprove,
  onReject,
  onDelete,
}: {
  onClear: () => void;
  selected: CommRow;
  isAdmin: boolean;
  onEdit: (r: CommRow) => void;
  onToggle: (r: CommRow) => void;
  onApprove: (r: CommRow) => void;
  onReject: (r: CommRow) => void;
  onDelete: (r: CommRow) => void;
}) {
  const none = selected === null;
  const active = selected?.active ?? true;
  const deleteBlocked = selected !== null && !selected.canDelete;
  return (
    <SelectionBar selectedLabel={selected.name} onClear={onClear} ariaLabel="선택한 위원회 작업">
      {isAdmin && selected?.status === "PENDING" && (
        <>
          <Button size="sm" onClick={() => onApprove(selected)}>
            <Check aria-hidden /> 승인
          </Button>
          <Button size="sm" variant="outline" onClick={() => onReject(selected)} className={DANGER_BUTTON}>
            <Undo2 aria-hidden /> 반려
          </Button>
          <span className="mx-0.5 h-5 w-px bg-brand-soft" aria-hidden />
        </>
      )}
      <Button size="sm" variant="outline" disabled={none} onClick={() => selected && onEdit(selected)}>
        <Pencil aria-hidden /> 수정
      </Button>
      <Button
        size="sm"
        variant="outline"
        disabled={none}
        onClick={() => selected && onToggle(selected)}
        className={cn("w-[6.5rem]", !none && (active ? DANGER_BUTTON : SUCCESS_BUTTON))}
      >
        {active ? <Ban aria-hidden /> : <RotateCcw aria-hidden />}
        {active ? "비활성화" : "활성화"}
      </Button>
      <WithReason reason={deleteBlocked ? "위촉 기록(해촉 포함)이나 회의내역이 있어 지울 수 없습니다. 위원 명부·회의내역에서 먼저 삭제하세요." : null}>
        <Button
          size="sm"
          variant="outline"
          disabled={none || deleteBlocked}
          onClick={() => selected && onDelete(selected)}
          className={cn(!none && !deleteBlocked && DANGER_BUTTON)}
        >
          <Trash2 aria-hidden /> 삭제
        </Button>
      </WithReason>
    </SelectionBar>
  );
}
