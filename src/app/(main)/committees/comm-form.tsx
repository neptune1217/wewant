"use client";

/** 위원회 등록·수정 대화상자 (목록과 상세 화면이 함께 쓴다) */
import { useRouter } from "next/navigation";
import { useState } from "react";
import { FormDialog } from "@/components/form/form-dialog";
import { ComboField } from "@/components/form/combo-field";
import { FormField, SelectField } from "@/components/form/form-field";
import { Input } from "@/components/ui/input";
import { createComm, updateComm } from "./actions";

export type Option = { value: string; label: string };

/** 수정 대화상자에 채울 값 — 편집 권한이 있는 위원회만 화면으로 보낸다 */
export type CommEditPayload = {
  id: string;
  comm_name: string;
  dept_id: string;
  mng_user_id: string;
  inst_basis: "LAW" | "ORDINANCE" | "RULE" | "DIRECTIVE" | "ETC";
  inst_type: "MANDATORY" | "OPTIONAL";
  legal_1: string | null;
  legal_2: string | null;
  op_type: "STANDING" | "NON_STANDING";
  member_cap: number;
  /** 범위 정원의 최소 정원 (고정 정원이면 null) */
  member_cap_min: number | null;
  /** 임기 방식: 고정 임기 / 임기 없음(무기한) / 회의별 위촉 */
  term_mode: "FIXED" | "NONE" | "PER_MEETING";
  /** 고정 임기일 때만 (그 밖에는 null) */
  term_yr: number | null;
  reappoint_num: number | null;
};

const TERM_MODE_OPTIONS = [
  { value: "FIXED", label: "고정 임기 (예: 2년)" },
  { value: "NONE", label: "임기 없음 (무기한)" },
  { value: "PER_MEETING", label: "회의별 위촉 (안건 심의가 끝나면 해촉)" },
];

const REAPPOINT_MODE_OPTIONS = [
  { value: "LIMITED", label: "횟수 지정" },
  { value: "UNLIMITED", label: "제한 없음" },
];

const TERM_MODE_HINT: Record<string, string> = {
  FIXED: "위촉직 만료 예정일 = 위촉일 + 임기 − 1일, 연임할 수 있습니다.",
  NONE: "임기 규정이 없는 위원회입니다(당연직만 있거나, 위촉직이어도 기한 없음). 만료 예정일·연임이 없고 해촉할 때까지 재임합니다.",
  PER_MEETING: "회의 때마다 위촉합니다. 위촉일은 회의일, 만료 예정일은 심의가 끝나는 날(며칠 뒤도 가능). 연임 없음, 임기만료 알림 제외.",
};

export type CommFormOptions = {
  isAdmin: boolean;
  me: { id: string; name: string };
  deptOptions: Option[];
  /** 담당자 후보(활성 사용자) — 총괄만 고른다 */
  managerOptions: Option[];
  /** 새 위원회의 기본 소관부서 (본인 부서) */
  defaultDeptId: string;
};

const BASIS_OPTIONS: Option[] = [
  { value: "LAW", label: "법령" },
  { value: "ORDINANCE", label: "조례" },
  { value: "RULE", label: "규칙" },
  { value: "DIRECTIVE", label: "훈령" },
  { value: "ETC", label: "기타" },
];
const INST_TYPE_OPTIONS: Option[] = [
  { value: "MANDATORY", label: "강행" },
  { value: "OPTIONAL", label: "임의" },
];
const CAP_MODE_OPTIONS: Option[] = [
  { value: "FIXED", label: "고정 (한 숫자)" },
  { value: "RANGE", label: "범위 (최소~최대)" },
];
/** 근거 자치법규명이 필수인 설치근거 */
const LOCAL_LAW_BASIS = ["ORDINANCE", "RULE", "DIRECTIVE"];
const OP_OPTIONS: Option[] = [
  { value: "STANDING", label: "상설" },
  { value: "NON_STANDING", label: "비상설" },
];

export function CommFormDialog({
  open,
  onOpenChange,
  current,
  options,
  currentLabels,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: CommEditPayload | null;
  options: CommFormOptions;
  /** 기존 값이 비활성이라 선택지에 없을 때 보여 줄 이름 */
  currentLabels?: { dept?: string; manager?: string };
}) {
  const router = useRouter();
  return (
    <FormDialog<{ commId: string } | undefined>
      open={open}
      onOpenChange={onOpenChange}
      title={current ? "위원회 수정" : "위원회 등록"}
      description={
        current
          ? undefined
          : options.isAdmin
            ? "총괄담당자가 등록한 위원회는 바로 승인됩니다."
            : "등록하면 승인 대기 상태가 되며, 총괄담당자가 승인하면 통계 등에 포함됩니다."
      }
      action={current ? updateComm : createComm}
      onSuccess={(r) => {
        if (r.data?.commId) router.push(`/committees/${r.data.commId}`);
      }}
    >
      <CommFields current={current} options={options} currentLabels={currentLabels} />
    </FormDialog>
  );
}

function withCurrent(opts: Option[], value: string | undefined, label: string | undefined): Option[] {
  if (!value || opts.some((o) => o.value === value)) return opts;
  return [{ value, label: `${label ?? value} (비활성)` }, ...opts];
}

function CommFields({
  current,
  options,
  currentLabels,
}: {
  current: CommEditPayload | null;
  options: CommFormOptions;
  currentLabels?: { dept?: string; manager?: string };
}) {
  const [basis, setBasis] = useState<string>(current?.inst_basis ?? "ORDINANCE");
  const [capMode, setCapMode] = useState<string>(current?.member_cap_min != null ? "RANGE" : "FIXED");
  const [termMode, setTermMode] = useState<string>(current?.term_mode ?? "FIXED");
  // 고정 임기의 연임 제한: 횟수 지정 / 제한 없음(저장된 연임 가능횟수가 비어 있으면 제한 없음)
  const [reappointMode, setReappointMode] = useState<string>(
    current?.term_mode === "FIXED" && current.reappoint_num === null ? "UNLIMITED" : "LIMITED",
  );

  return (
    <div className="grid max-h-[60vh] gap-4 overflow-y-auto pr-1 sm:grid-cols-2">
      {current && <input type="hidden" name="id" value={current.id} />}
      <p className="text-xs text-muted-foreground sm:col-span-2">
        <span className="text-destructive">*</span> 표시는 필수 입력입니다.
      </p>
      <div className="sm:col-span-2">
        <FormField name="comm_name" label="위원회명" required>
          <Input id="comm_name" name="comm_name" defaultValue={current?.comm_name} required autoFocus />
        </FormField>
      </div>
      <FormField name="dept_id" label="소관부서" hint="통계 집계 기준입니다. 부서명을 입력해 찾을 수 있습니다." required>
        <ComboField
          name="dept_id"
          defaultValue={current?.dept_id ?? options.defaultDeptId}
          options={withCurrent(options.deptOptions, current?.dept_id, currentLabels?.dept)}
          placeholder="부서명 입력 또는 선택"
        />
      </FormField>
      <FormField
        name="mng_user_id"
        label="담당자"
        hint={options.isAdmin ? "편집 권한은 담당자 한 사람에게만 있습니다." : "담당자 변경은 총괄담당자에게 요청하세요."}
        required
      >
        {options.isAdmin ? (
          <ComboField
            name="mng_user_id"
            defaultValue={current?.mng_user_id ?? options.me.id}
            options={withCurrent(options.managerOptions, current?.mng_user_id, currentLabels?.manager)}
            placeholder="이름·부서 입력 또는 선택"
          />
        ) : (
          <>
            <input type="hidden" name="mng_user_id" value={current?.mng_user_id ?? options.me.id} />
            <Input disabled value={current ? (currentLabels?.manager ?? options.me.name) : options.me.name} />
          </>
        )}
      </FormField>
      <FormField name="inst_basis" label="설치근거" required>
        <SelectField name="inst_basis" value={basis} onValueChange={setBasis} options={BASIS_OPTIONS} />
      </FormField>
      <FormField name="inst_type" label="설치유형" required>
        <SelectField name="inst_type" defaultValue={current?.inst_type ?? "OPTIONAL"} options={INST_TYPE_OPTIONS} />
      </FormField>
      <FormField name="op_type" label="운영형태" required>
        <SelectField name="op_type" defaultValue={current?.op_type ?? "STANDING"} options={OP_OPTIONS} />
      </FormField>
      <div className="hidden sm:block" aria-hidden />
      <div className="sm:col-span-2">
        <FormField name="legal_1" label="근거법령명" required={basis === "LAW"}>
          <Input id="legal_1" name="legal_1" defaultValue={current?.legal_1 ?? ""} />
        </FormField>
      </div>
      <div className="sm:col-span-2">
        <FormField
          name="legal_2"
          label="근거 자치법규명 (조례·규칙·훈령)"
          required={LOCAL_LAW_BASIS.includes(basis)}
        >
          <Input id="legal_2" name="legal_2" defaultValue={current?.legal_2 ?? ""} />
        </FormField>
      </div>
      <FormField name="cap_mode" label="정원 방식" required>
        <SelectField name="cap_mode" value={capMode} onValueChange={setCapMode} options={CAP_MODE_OPTIONS} />
      </FormField>
      {capMode === "RANGE" ? (
        <div className="grid grid-cols-2 gap-3">
          <FormField name="member_cap_min" label="최소 정원" required>
            <Input
              id="member_cap_min"
              name="member_cap_min"
              type="number"
              min={1}
              defaultValue={current?.member_cap_min ?? undefined}
              required
            />
          </FormField>
          <FormField name="member_cap" label="최대 정원" required>
            <Input id="member_cap" name="member_cap" type="number" min={1} defaultValue={current?.member_cap} required />
          </FormField>
        </div>
      ) : (
        <FormField name="member_cap" label="정원" required>
          <Input id="member_cap" name="member_cap" type="number" min={1} defaultValue={current?.member_cap} required />
        </FormField>
      )}
      <div className="sm:col-span-2">
        <FormField
          name="term_mode"
          label="임기 방식"
          hint={TERM_MODE_HINT[termMode] + (current ? " 바꾸면 새 위촉부터 적용됩니다." : "")}
          required
        >
          <SelectField name="term_mode" value={termMode} onValueChange={setTermMode} options={TERM_MODE_OPTIONS} />
        </FormField>
      </div>
      {termMode === "FIXED" && (
        <>
          <FormField name="term_yr" label="임기 (년)" required>
            <Input id="term_yr" name="term_yr" type="number" min={1} max={10} defaultValue={current?.term_yr ?? 2} required />
          </FormField>
          <FormField name="reappoint_mode" label="연임 제한" required>
            <SelectField
              name="reappoint_mode"
              value={reappointMode}
              onValueChange={setReappointMode}
              options={REAPPOINT_MODE_OPTIONS}
            />
          </FormField>
          {reappointMode === "LIMITED" ? (
            <FormField name="reappoint_num" label="연임 가능횟수" hint="0이면 연임할 수 없습니다." required>
              <Input
                id="reappoint_num"
                name="reappoint_num"
                type="number"
                min={0}
                max={20}
                defaultValue={current?.reappoint_num ?? 1}
                required
              />
            </FormField>
          ) : (
            <p className="self-end pb-2 text-xs text-muted-foreground">연임 횟수에 제한이 없습니다. 몇 번째 연임이든 경고하지 않습니다.</p>
          )}
        </>
      )}
    </div>
  );
}
