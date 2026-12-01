import { FileDown, RotateCcw, Search } from "lucide-react";
import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { loadMemberRows } from "@/lib/members";
import { isAdmin, requireUser } from "@/lib/permissions";
import {
  filterMembers,
  filterToQuery,
  parseMemberFilter,
  REAPPOINT_LABEL,
  STATUS_LABEL,
} from "@/lib/rules/member-filter";
import { MembersTable } from "./members-table";

export const metadata: Metadata = { title: "위원 조회 | 춘천시 위원회·위원 통합관리" };

/**
 * 위원 조회 — 열람 권한이 있는 위원회의 위촉 건을 조건으로 걸러 보고 엑셀로 내보낸다.
 * 조건은 주소(URL)에 담고, 엑셀 내보내기(/members/export)도 같은 조건·같은 함수로 거른다.
 */
export default async function MembersPage({ searchParams }: PageProps<"/members">) {
  const user = await requireUser();
  const filter = parseMemberFilter(await searchParams);
  const { rows, commOptions, deptOptions } = await loadMemberRows(user);
  const result = filterMembers(rows, filter);
  const query = filterToQuery(filter);

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        title="위원 조회"
        description={
          isAdmin(user)
            ? "모든 위원회의 위원을 조건으로 걸러 보고 엑셀로 내보냅니다."
            : "본인 담당 위원회와 열람 승인 기간 중인 위원회의 위원만 조회됩니다."
        }
      />

      {/* 조회 조건 상자 — 목록 화면 공통 모양(같은 폭 격자)과 맞춘다. 조건은 주소에 담겨 엑셀과 공유 */}
      <form method="get" aria-label="조회 조건" className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4">
        <div className="grid grid-cols-2 sm:grid-cols-[repeat(auto-fill,minmax(10.5rem,1fr))] gap-3">
        <Field label="성명" htmlFor="f-name">
          <Input id="f-name" name="name" defaultValue={filter.name ?? ""} maxLength={30} />
        </Field>
        <Field label="출생연도" htmlFor="f-from" wide>
          <div className="flex items-center gap-1">
            <Input id="f-from" name="birthFrom" inputMode="numeric" placeholder="부터" defaultValue={filter.birthFrom ?? ""} maxLength={4} />
            <span className="text-muted-foreground">~</span>
            <Input aria-label="출생연도 까지" name="birthTo" inputMode="numeric" placeholder="까지" defaultValue={filter.birthTo ?? ""} maxLength={4} />
          </div>
        </Field>
        <Field label="성별" htmlFor="f-gender">
          <NativeSelect id="f-gender" name="gender" value={filter.gender} options={[["MALE", "남"], ["FEMALE", "여"]]} />
        </Field>
        <Field label="위촉유형" htmlFor="f-type">
          <NativeSelect id="f-type" name="type" value={filter.type} options={[["EX_OFFICIO", "당연직"], ["APPOINTED", "위촉직"]]} />
        </Field>
        <Field label="연임횟수" htmlFor="f-reappoint">
          <NativeSelect
            id="f-reappoint"
            name="reappoint"
            value={filter.reappoint}
            options={Object.entries(REAPPOINT_LABEL)}
          />
        </Field>
        <Field label="위해촉 상태" htmlFor="f-status">
          <NativeSelect
            id="f-status"
            name="status"
            value={filter.status}
            options={Object.entries(STATUS_LABEL)}
            allLabel={null}
          />
        </Field>
        <Field label="위원회" htmlFor="f-comm">
          <NativeSelect id="f-comm" name="comm" value={filter.commId} options={commOptions.map((o) => [o.value, o.label])} />
        </Field>
        <Field label="부서" htmlFor="f-dept">
          <NativeSelect id="f-dept" name="dept" value={filter.deptId} options={deptOptions.map((o) => [o.value, o.label])} />
        </Field>
        </div>
        <div className="flex items-center justify-end gap-2 border-t border-border pt-3">
          <Link href="/members" className={buttonVariants({ variant: "ghost", className: "text-muted-foreground" })}>
            <RotateCcw aria-hidden /> 조건 초기화
          </Link>
          <Button type="submit" className="min-w-24">
            <Search aria-hidden /> 조회
          </Button>
        </div>
      </form>

      <MembersTable
        rows={result}
        toolbar={
          result.length > 0 ? (
            // 파일 내려받기는 화면 이동이 아니므로 일반 링크(a)를 쓴다
            <a href={`/members/export${query ? `?${query}` : ""}`} className={buttonVariants({ variant: "outline" })}>
              <FileDown aria-hidden /> 엑셀 내보내기
            </a>
          ) : undefined
        }
      />
    </section>
  );
}

function Field({
  label,
  htmlFor,
  wide = false,
  children,
}: {
  label: string;
  htmlFor: string;
  /** 두 칸 폭 (출생연도 범위처럼 입력칸이 둘인 경우) */
  wide?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={wide ? "col-span-2 flex min-w-0 flex-col gap-1.5" : "flex min-w-0 flex-col gap-1.5"}>
      <Label htmlFor={htmlFor} className="text-xs font-medium text-muted-foreground">
        {label}
      </Label>
      {children}
    </div>
  );
}

/** GET 양식에 그대로 실리는 기본 선택 상자 */
function NativeSelect({
  id,
  name,
  value,
  options,
  allLabel = "전체",
}: {
  id: string;
  name: string;
  value: string | undefined;
  options: [string, string][];
  /** null이면 "전체" 선택지를 두지 않는다 */
  allLabel?: string | null;
}) {
  return (
    <select
      id={id}
      name={name}
      defaultValue={value ?? ""}
      className="h-9 w-full min-w-0 rounded-md border border-input bg-card px-2.5 text-sm shadow-xs outline-none transition-[border-color,box-shadow] hover:border-brand-accent/60 focus-visible:border-brand-accent focus-visible:ring-3 focus-visible:ring-brand-accent/20"
    >
      {allLabel !== null && <option value="">{allLabel}</option>}
      {options.map(([v, l]) => (
        <option key={v} value={v}>
          {l}
        </option>
      ))}
    </select>
  );
}
