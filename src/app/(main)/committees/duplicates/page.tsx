import { PageHeader } from "@/components/page-header";
import type { Metadata } from "next";
import Link from "next/link";
import { DupWarningIcon } from "@/components/dup-warning-icon";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { prisma } from "@/lib/db";
import { getActiveAppointRows, summarize, type DupAppointRow } from "@/lib/duplicates";
import { GENDER_LABEL } from "@/lib/enum-labels";
import { requireUser } from "@/lib/permissions";
import { DUP_WARN_THRESHOLD } from "@/lib/rules/duplicate-rules";
import { formatDate, parseDate } from "@/lib/rules/term";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "중복위촉 조회 | 춘천시 위원회·위원 통합관리" };

const MAX_PERSONS = 50;

/**
 * 중복위촉 조회 — 성명(+생년월일)으로 검색해 인물별로 재임 중인 위원회와 위촉직 건수를 보여 준다.
 * 총괄·부서 계정 모두 쓸 수 있다. 다른 위원회 정보는 최소 정보(위원회명·소관부서·담당자·담당자 내선·위촉유형)만.
 * 건수에 들어가는 위촉직을 위에, 들어가지 않는 건(당연직·비활성·승인 대기)을 아래에 따로 보여 준다.
 * 조회만 하므로 이력(TB_AuditLog)은 남기지 않는다.
 */
export default async function DuplicatesPage({ searchParams }: PageProps<"/committees/duplicates">) {
  await requireUser();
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
        where: { person_name: { contains: name }, person_activ: true, ...(birth ? { birth_date: birth } : {}) },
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
  const sameNames = new Set(
    shown.map((p) => p.person_name).filter((n, i, all) => all.indexOf(n) !== i),
  );

  return (
    <section className="flex flex-col gap-5">
      <PageHeader
        title="중복위촉 조회"
        description={`위촉직 건수는 운영 중(승인된 활성) 위원회에서 지금 재임 중인 위촉직만 셉니다. 당연직은 세지 않습니다. ${DUP_WARN_THRESHOLD}개 이상이면 경고 아이콘이 붙습니다(조례상 3개까지가 원칙, 입력은 막지 않음).`}
      />

      <form method="get" className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-5">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dup-name">성명</Label>
          <Input id="dup-name" name="name" defaultValue={name} required maxLength={30} className="w-44" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="dup-birth">생년월일 (선택)</Label>
          <Input id="dup-birth" name="birth" type="date" defaultValue={birthRaw} className="w-44" />
        </div>
        <Button type="submit">조회</Button>
        {birthError && <p className="text-sm text-destructive">생년월일이 올바른 날짜가 아닙니다.</p>}
      </form>

      {!searched ? (
        <p className="text-sm text-muted-foreground">성명을 입력하고 조회하세요. 생년월일을 함께 넣으면 동명이인을 좁힐 수 있습니다.</p>
      ) : people.length === 0 ? (
        <p className="text-sm text-muted-foreground">검색 결과가 없습니다.</p>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <p className="text-base font-semibold" data-testid="dup-result">
              조회 결과: {people.length}명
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
                    <AppointTable rows={counted} />
                  )}
                </section>

                {/* ② 건수에 들어가지 않는 건 (당연직·비활성·승인 대기 위원회) — 아래에 따로 */}
                {excluded.length > 0 && (
                  <section aria-label="집계되지 않는 건" className="border-t border-dashed border-border bg-muted/30">
                    <h3 className="px-4 pt-3 pb-1 text-sm font-medium text-muted-foreground">
                      집계되지 않는 건 {excluded.length}개{" "}
                      <span className="font-normal">(당연직·비활성 위원회·승인 대기 위원회)</span>
                    </h3>
                    <AppointTable rows={excluded} showReason />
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
function AppointTable({ rows, showReason = false }: { rows: DupAppointRow[]; showReason?: boolean }) {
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
                <Link href={`/committees/${r.commId}`} className="underline-offset-2 hover:underline">
                  {r.commName}
                </Link>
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
