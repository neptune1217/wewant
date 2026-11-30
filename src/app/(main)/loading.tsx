/** 화면을 불러오는 동안 보이는 자리 표시 */
export default function Loading() {
  return (
    <div className="flex animate-pulse flex-col gap-6" aria-busy="true" aria-label="불러오는 중">
      <div className="flex flex-col gap-2">
        <div className="h-7 w-48 rounded-md bg-muted" />
        <div className="h-4 w-80 max-w-full rounded-md bg-muted" />
      </div>
      <div className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="h-5 rounded bg-muted" style={{ width: `${90 - i * 7}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
