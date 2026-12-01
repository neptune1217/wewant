"use client";

/**
 * 글자로 찾아 고르는 선택칸 (콤보박스).
 * - 칸을 누르면 전체 목록이 열리고, 글자를 입력하면 그 글자가 들어간 항목만 남는다
 * - ↑↓로 이동, Enter로 선택, Esc로 닫기. 마우스로 골라도 된다
 * - 폼에는 숨은 칸(name)으로 고른 값(코드)을 보낸다
 */
import { Check, ChevronsUpDown } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { cn } from "cn";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";

type Option = { value: string; label: string };

export function ComboField({
  name,
  options,
  defaultValue,
  placeholder = "입력해서 찾거나 목록에서 고르세요",
}: {
  name: string;
  options: Option[];
  defaultValue?: string;
  placeholder?: string;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  /** 입력 중인 검색어. null이면 입력 중이 아님 → 고른 항목 이름을 보여 준다 */
  const [query, setQuery] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const anchorRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();

  const selected = options.find((o) => o.value === value);
  const q = (query ?? "").trim().toLowerCase();
  const filtered = q ? options.filter((o) => o.label.toLowerCase().includes(q)) : options;

  // 목록을 열면 고른 항목에, 검색하면 첫 항목에 맞춘다
  useEffect(() => {
    if (!open) return;
    const i = q ? 0 : Math.max(0, options.findIndex((o) => o.value === value));
    // eslint-disable-next-line react-hooks/set-state-in-effect -- 목록이 열리거나 검색어가 바뀔 때 강조 위치를 맞춘다
    setActive(i);
  }, [open, q, options, value]);

  // 강조된 항목이 보이도록 스크롤
  useEffect(() => {
    if (!open) return;
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active, open]);

  const choose = (o: Option) => {
    setValue(o.value);
    setQuery(null);
    setOpen(false);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.nativeEvent.isComposing) return; // 한글 조합 중에는 키 처리하지 않는다
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!open) return setOpen(true);
      const n = filtered.length;
      if (n) setActive((i) => (e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n));
    } else if (e.key === "Enter" && open) {
      e.preventDefault(); // 폼 제출 대신 선택
      const o = filtered[active];
      if (o) choose(o);
    } else if (e.key === "Escape" && open) {
      e.preventDefault();
      e.stopPropagation(); // 대화상자까지 닫히지 않게
      setQuery(null);
      setOpen(false);
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <input type="hidden" name={name} value={value} />
      <PopoverAnchor asChild>
        <div ref={anchorRef} className="relative">
          <input
            id={name}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={open && filtered[active] ? `${listId}-${active}` : undefined}
            autoComplete="off"
            value={query ?? selected?.label ?? ""}
            placeholder={placeholder}
            onFocus={(e) => e.currentTarget.select()}
            onClick={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onKeyDown={onKeyDown}
            onBlur={() => {
              setQuery(null);
              setOpen(false);
            }}
            className="h-9 w-full min-w-0 rounded-md border border-input bg-card py-1 pr-8 pl-3 text-sm text-foreground shadow-xs transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-muted-foreground hover:border-brand-accent/60 focus-visible:border-brand-accent focus-visible:ring-3 focus-visible:ring-brand-accent/20 aria-invalid:border-destructive"
          />
          <ChevronsUpDown
            className="pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2 text-muted-foreground"
            aria-hidden
          />
        </div>
      </PopoverAnchor>
      <PopoverContent
        align="start"
        className="w-max max-w-[min(26rem,calc(100vw-2rem))] min-w-(--radix-popover-trigger-width) gap-0 p-1"
        onOpenAutoFocus={(e) => e.preventDefault()} // 입력칸에 계속 글자를 칠 수 있게
        onInteractOutside={(e) => {
          if (anchorRef.current?.contains(e.target as Node)) e.preventDefault();
        }}
      >
        <ul ref={listRef} id={listId} role="listbox" className="max-h-64 overflow-y-auto">
          {filtered.length === 0 ? (
            <li className="px-2.5 py-6 text-center text-sm text-muted-foreground">
              &ldquo;{query?.trim()}&rdquo;이(가) 들어간 항목이 없습니다.
            </li>
          ) : (
            filtered.map((o, i) => (
              <li
                key={o.value}
                id={`${listId}-${i}`}
                data-index={i}
                role="option"
                aria-selected={o.value === value}
                onMouseDown={(e) => e.preventDefault()} // 입력칸 포커스 유지
                onMouseMove={() => setActive(i)}
                onClick={() => choose(o)}
                className={cn(
                  "flex cursor-default items-center gap-2 rounded-md px-2.5 py-1.5 text-sm",
                  i === active && "bg-selected text-brand",
                )}
              >
                <Check className={cn("size-4 shrink-0", o.value === value ? "text-brand" : "invisible")} aria-hidden />
                <span className="truncate">{o.label}</span>
              </li>
            ))
          )}
        </ul>
      </PopoverContent>
    </Popover>
  );
}
