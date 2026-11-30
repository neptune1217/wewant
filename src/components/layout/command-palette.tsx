"use client";

/**
 * 통합 검색 (Ctrl+K) — 화면 이동, 위원회 이름 검색, 위원·중복위촉 조회로 바로 가기.
 * 위원 정보는 여기서 보여 주지 않고 각 조회 화면으로 보내 그 화면의 권한 규칙을 따른다.
 */
import { useRouter } from "next/navigation";
import { CornerDownLeft, Landmark, UserSearch, Users } from "lucide-react";
import { useEffect, useState, useTransition } from "react";
import { searchCommittees, type CommitteeHit } from "@/app/(main)/search-actions";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from "@/components/ui/command";
import { visibleGroups } from "./nav-items";
import { useShell } from "./shell-context";

export function CommandPalette({ isAdmin }: { isAdmin: boolean }) {
  const router = useRouter();
  const { paletteOpen, setPaletteOpen } = useShell();
  const [query, setQuery] = useState("");
  const [comms, setComms] = useState<CommitteeHit[]>([]);
  const [pending, startTransition] = useTransition();
  const q = query.trim();

  // 입력이 멈추면(200ms) 위원회 검색
  useEffect(() => {
    if (!paletteOpen) return;
    const t = setTimeout(() => {
      startTransition(async () => setComms(await searchCommittees(q)));
    }, 200);
    return () => clearTimeout(t);
  }, [q, paletteOpen]);

  const go = (href: string) => {
    setPaletteOpen(false);
    setQuery("");
    router.push(href);
  };

  return (
    <CommandDialog open={paletteOpen} onOpenChange={setPaletteOpen}>
      <CommandInput placeholder="화면 이름, 위원회 이름, 위원 성명을 입력하세요" value={query} onValueChange={setQuery} />
      <CommandList>
        <CommandEmpty>{pending ? "찾는 중…" : "검색 결과가 없습니다."}</CommandEmpty>

        {q && (
          <CommandGroup heading="위원 찾기">
            <CommandItem value={`위원 조회 ${q}`} onSelect={() => go(`/members?name=${encodeURIComponent(q)}&status=ALL`)}>
              <Users aria-hidden />
              위원 조회에서 &ldquo;{q}&rdquo; 찾기
              <CommandShortcut>
                <CornerDownLeft className="size-3" aria-hidden />
              </CommandShortcut>
            </CommandItem>
            <CommandItem value={`중복위촉 ${q}`} onSelect={() => go(`/committees/duplicates?name=${encodeURIComponent(q)}`)}>
              <UserSearch aria-hidden />
              중복위촉 조회에서 &ldquo;{q}&rdquo; 찾기
            </CommandItem>
          </CommandGroup>
        )}

        {comms.length > 0 && (
          <CommandGroup heading="위원회">
            {comms.map((c) => (
              <CommandItem key={c.id} value={`위원회 ${c.name} ${c.dept} ${c.id}`} onSelect={() => go(`/committees/${c.id}`)}>
                <Landmark aria-hidden />
                <span className="truncate">{c.name}</span>
                <span className="truncate text-xs text-muted-foreground">{c.dept}</span>
                <CommandShortcut className="tracking-normal">{c.status}</CommandShortcut>
              </CommandItem>
            ))}
          </CommandGroup>
        )}

        <CommandSeparator />
        {visibleGroups(isAdmin).map((g) => (
          <CommandGroup key={g.label} heading={`화면 — ${g.label}`}>
            {g.items.map((i) => (
              <CommandItem key={i.href} value={`화면 ${i.label} ${i.keywords ?? ""}`} onSelect={() => go(i.href)}>
                <i.icon aria-hidden />
                {i.label}
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
      <div className="flex items-center gap-3 border-t bg-muted/50 px-4 py-2 text-[11px] text-muted-foreground">
        <span>↑↓ 이동</span>
        <span>Enter 열기</span>
        <span>Esc 닫기</span>
      </div>
    </CommandDialog>
  );
}
