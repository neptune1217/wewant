import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { Eye, Hash, Info, Search, TriangleAlert } from "lucide-react";
import { AccessStatusBadge } from "@/components/access-status-badge";
import { DupWarningIcon } from "@/components/dup-warning-icon";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { getActiveAppointRows, summarize, type DupAppointRow } from "@/lib/duplicates";
import { GENDER_LABEL } from "@/lib/enum-labels";
import { canViewCommDetail, requireUser, todayKST } from "@/lib/permissions";
import { accessStatus, type AccessStatusKind } from "@/lib/rules/access-rules";
import { DUP_WARN_THRESHOLD } from "@/lib/rules/duplicate-rules";
import { formatDate, parseDate } from "@/lib/rules/term";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "중복위촉 조회 | 춘천시 위원회·위원 통합관리" };

const MAX_PERSONS = 50;

/**
 * 중복위촉 조회 — 성명(정확히 일치, +생년월일)으로 검색해 인물별로 재임 중인 위원회와 위촉직 건수를 보여 준다.
 * 총괄·부서 계정 모두 쓸 수 있다. 다른 위원회 정보는 최소 정보(위원회명·소관부서·담당자·담당자 내선·위촉유형)만.
 * 건수에 들어가는 위촉직을 위에, 들어가지 않는 건(당연직·비활성·승인 대기)을 아래에 따로 보여 준다.
 * 조회만 하므로 이력(TB_AuditLog)은 남기지 않는다.
 */
export default async function DuplicatesPage({ searchParams }: PageProps<"/committees/duplicates">) {
  const user = await requireUser();
  const today = todayKST();
  const sp = await searchParams;
  const name = (typeof sp.name === "string" ? sp.name : "").trim().slice(0, 30);
  const birthRaw = (typeof sp.birth === "string" ? sp.birth : "").trim();

  let birth: Date | null = null;
  let birthError = false;
  if (birthRaw) {
    try {
      birth = parseDate(birthRaw);
    } catch {
      birthError = true;
    }
  }

  const searched = name.length > 0 && !birthError;
  const persons = searched
    ? await prisma.tB_Person.findMany({
        // 성명이 정확히 같을 때만 (한 글자만 넣어 여러 사람의 위촉 정보를 훑어보지 못하게)
        where: { person_name: name, person_activ: true, ...(birth ? { birth_date: birth } : {}) },
        orderBy: [{ person_name: "asc" }, { birth_date: "asc" }, { person_id: "asc" }],
        take: MAX_PERSONS + 1,
      })
    : [];
  const shown = persons.slice(0, MAX_PERSONS);
  const rowsByPerson = await getActiveAppointRows(shown.map((p) => p.person_id));
  const people = shown
    .map((p) => {
      const rows = rowsByPerson.get(p.person_id) ?? [];
      return { person: p, rows, dup: summarize(rows) };
    })
    // 위촉직이 많은 사람부터
    .sort((a, b) => b.dup.count - a.dup.count);
  // 위원회마다 내가 상세를 볼 수 있는지 (담당자·총괄·열람 승인 기간) + 내 열람 요청 상태
  const commIds = [...new Set([...rowsByPerson.values()].flat().map((r) => r.commId))];
  const myReqs = commIds.length
    ? await prisma.tB_AccessReq.findMany({
        where: { req_user_id: user.userId, comm_id: { in: commIds } },
        select: { req_id: true, comm_id: true, req_status: true, req_at: true, view_until: true },
      })
    : [];
  const accessOf = (r: DupAppointRow): CommAccess => {
    const mine = myReqs.filter((q) => q.comm_id === r.commId);
    const canView = canViewCommDetail(
      user,
      { mngUserId: r.mngUserId },
      mine.map((q) => ({ reqUserId: user.userId, status: q.req_status, viewUntil: q.view_until })),
      today,
    );
    if (canView) return { canView, kind: "NONE", viewUntil: null };
    const s = accessStatus(
      mine.map((q) => ({ reqId: q.req_id, status: q.req_status, reqAt: q.req_at, viewUntil: q.view_until })),
      today,
    );
    return { canView, kind: s.kind, viewUntil: s.viewUntil ? formatDate(s.viewUntil) : null };
  };

  const sameNames = new Set(
    shown.map((p) => p.person_name).filter((n, i, all) => all.indexOf(n) !== i),
  );

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        title="중복위촉 조회"
        description="한 사람이 지금 몇 개 위원회에 위촉되어 있는지 확인합니다."
      />

      {/* 조회 칸과 안내를 한 상자에 — 안내는 짧은 세 줄로 */}
      <form method="get" className="flex flex-col gap-4 rounded-lg border border-border bg-card p-5">
        <div className="flex flex-wrap items-end gap-3">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dup-name">성명</Label>
          <Input
            id="dup-name"
            name="name"
            defaultValue={name}
            required
            minLength={2}
            maxLength={30}
            placeholder="예: 홍길동"
            className="w-44"
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dup-birth">생년월일 (선택)</Label>
          <Input id="dup-birth" name="birth" type="date" defaultValue={birthRaw} className="w-44" />
        </div>
        <Button type="submit">조회</Button>
        {birthError && <p className="text-sm text-destructive">생년월일이 올바른 날짜가 아닙니다.</p>}
        </div>
        <ul className="flex flex-col gap-1 border-t border-border pt-3 text-[13px] text-muted-foreground">
          <li className="flex gap-2">
            <Search className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
            <span>
              성명은 <b className="text-foreground">정확히</b> 입력 · 동명이인은 생년월일로 구분
            </span>
          </li>
          <li className="flex gap-2">
            <Hash className="mt-0.5 size-3.5 shrink-0 text-brand" aria-hidden />
            <span>
              건수는 <b className="text-foreground">운영 중 위원회의 위촉직</b>만 셈 · 당연직 제외
            </span>
          </li>
          <li className="flex gap-2">
            <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" aria-hidden />
            <span>
              <b className="text-foreground">{DUP_WARN_THRESHOLD}개 이상</b>이면 경고 (조례상 3개까지)
            </span>
          </li>
        </ul>
      </form>

      {!searched ? null : people.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          &lsquo;{name}&rsquo;(으)로 등록된 인물이 없습니다. 성명을 띄어쓰기까지 정확히 입력했는지 확인하세요.
        </p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-base font-semibold" data-testid="dup-result">
              조회 결과: {people.length}명
            </p>
            <p className="flex items-start gap-1.5 text-[13px] text-muted-foreground">
              <Info className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>
                위원회명을 누르면 상세 화면으로 갑니다. 내 담당이 아닌 위원회는 <b className="text-foreground">[열람 요청]</b>을 눌러
                담당자에게 열람 승인을 받으면 위원 명부까지 볼 수 있습니다.
              </span>
            </p>
            {(persons.length > MAX_PERSONS || sameNames.size > 0) && (
              <p className="text-[13px] text-muted-foreground">
                {persons.length > MAX_PERSONS && `${MAX_PERSONS}명이 넘어 앞의 ${MAX_PERSONS}명만 보여 줍니다. `}
                {sameNames.size > 0 && "같은 성명의 인물이 있습니다 — 생년월일·성별로 구분하세요."}
              </p>
            )}
          </div>
          {people.map(({ person, rows, dup }) => {
            const counted = rows.filter((r) => r.counted);
            const excluded = rows.filter((r) => !r.counted);
            return (
              <article key={person.person_id} className="overflow-hidden rounded-lg border border-border bg-card">
                <header className="flex flex-wrap items-center gap-2 border-b px-4 py-3">
                  <span className="font-semibold">{person.person_name}</span>
                  <DupWarningIcon info={dup} />
                  <span className="text-sm text-muted-foreground">
                    {GENDER_LABEL[person.person_gender]} · {formatDate(person.birth_date)}
                    {person.is_public ? " · 공무원" : ""}
                  </span>
                </header>

                {/* ① 중복위촉 건수에 들어가는 위촉직 */}
                <section aria-label="집계되는 위촉직">
                  <h3
                    className={cn(
                      "px-4 pt-3 pb-1 text-sm font-semibold",
                      dup.warn ? "text-destructive" : "text-foreground",
                    )}
                  >
                    집계되는 위촉직 {counted.length}개
                    {dup.warn && <span className="ml-1.5 font-normal">— {DUP_WARN_THRESHOLD}개 이상(중복위촉 주의)</span>}
                  </h3>
                  {counted.length === 0 ? (
                    <p className="px-4 pb-3 text-sm text-muted-foreground">운영 중인 위원회에서 재임 중인 위촉직이 없습니다.</p>
                  ) : (
                    <AppointTable rows={counted} accessOf={accessOf} />
                  )}
                </section>

                {/* ② 건수에 들어가지 않는 건 (당연직·비활성·승인 대기 위원회) — 아래에 따로 */}
                {excluded.length > 0 && (
                  <section aria-label="집계되지 않는 건" className="border-t border-dashed border-border bg-muted/30">
                    <h3 className="px-4 pt-3 pb-1 text-sm font-medium text-muted-foreground">
                      집계되지 않는 건 {excluded.length}개{" "}
                      <span className="font-normal">(당연직·비활성 위원회·승인 대기 위원회)</span>
                    </h3>
                    <AppointTable rows={excluded} accessOf={accessOf} showReason />
                  </section>
                )}
                {rows.length === 0 && (
                  <p className="px-4 pb-3 text-sm text-muted-foreground">재임 중인 위원회가 없습니다.</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

/** 재임 중 위촉 건 표 — 위원회·소관부서·담당자·내선·위촉유형 (+ 제외 사유) */
type CommAccess = { canView: boolean; kind: AccessStatusKind; viewUntil: string | null };

function AppointTable({
  rows,
  accessOf,
  showReason = false,
}: {
  rows: DupAppointRow[];
  accessOf: (r: DupAppointRow) => CommAccess;
  showReason?: boolean;
}) {
  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>위원회</TableHead>
            <TableHead>소관부서</TableHead>
            <TableHead>담당자</TableHead>
            <TableHead>담당자 내선</TableHead>
            <TableHead>위촉유형</TableHead>
            {showReason && <TableHead>제외 사유</TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r, i) => (
            <TableRow key={`${r.commId}-${i}`}>
              <TableCell>
                <CommCell row={r} access={accessOf(r)} />
              </TableCell>
              <TableCell>{r.deptName}</TableCell>
              <TableCell>{r.mngUserName}</TableCell>
              <TableCell className="tabular-nums">{r.mngUserPhone}</TableCell>
              <TableCell>{r.typeLabel}</TableCell>
              {showReason && <TableCell className="text-muted-foreground">{r.excludeReason}</TableCell>}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/**
 * 위원회명 칸 — 상세로 가는 링크. 볼 권한이 없으면 열람 요청 상태를 보여 주고,
 * 아직 요청하지 않았거나 다시 요청할 수 있으면 [열람 요청] 버튼(상세 화면의 요청 창으로)을 붙인다.
 */
function CommCell({ row, access }: { row: DupAppointRow; access: CommAccess }) {
  const href = `/committees/${row.commId}`;
  const canAsk = !access.canView && access.kind !== "PENDING";
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Link href={href} className="font-medium underline-offset-2 hover:underline">
        {row.commName}
      </Link>
      {!access.canView && <AccessStatusBadge kind={access.kind} viewUntil={access.viewUntil} />}
      {canAsk && (
        <Link href={`${href}#access-request`} className={buttonVariants({ size: "xs", variant: "outline" })}>
          <Eye aria-hidden /> 열람 요청
        </Link>
      )}
    </span>
  );
}
