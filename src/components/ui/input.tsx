import * as React from "react"
import { cn } from "cn"

/**
 * 날짜 칸(type="date")은 브라우저 기본값이 연도를 6자리(275760년)까지 받아서,
 * 1980을 치고 이어서 12를 쳐도 월로 넘어가지 않고 연도가 198012가 된다.
 * 가장 늦은 날짜를 9999-12-31로 정해 두면 연도가 4자리로 막혀 자동으로 월·일로 넘어간다.
 */
const DATE_MAX = "9999-12-31"

function Input({ className, type, max, ...props }: React.ComponentProps<"input">) {
  return (
    <input
      type={type}
      max={max ?? (type === "date" ? DATE_MAX : undefined)}
      data-slot="input"
      className={cn(
        "h-9 w-full min-w-0 rounded-md border border-input bg-card px-3 py-1 text-sm text-foreground shadow-xs transition-[border-color,box-shadow] duration-150 outline-none file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground hover:border-brand-accent/60 focus-visible:border-brand-accent focus-visible:ring-3 focus-visible:ring-brand-accent/20 focus-visible:outline-none disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-60 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/15",
        className
      )}
      {...props}
    />
  )
}

export { Input }
