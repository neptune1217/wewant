"use client";

/** 엑셀 일괄 등록: ② 파일 올리기 → 미리보기 → ③ 확정 */
import { Upload } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { toast } from "sonner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import { confirmImport, previewImport, type Preview, type PreviewRow } from "./actions";

const STATUS: Record<PreviewRow["status"], { label: string; className: string }> = {
  OK: { label: "정상", className: "bg-success-soft text-success" },
  WARN: { label: "경고", className: "bg-warning-soft text-warning" },
  ERROR: { label: "오류", className: "bg-destructive/15 text-destructive" },
};

export function ImportForm({ commId }: { commId: string }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [pending, startTransition] = useTransition();

  const formData = (extra?: Record<string, string>) => {
    const fd = new FormData();
    fd.set("comm_id", commId);
    if (file) fd.set("file", file);
    for (const [k, v] of Object.entries(extra ?? {})) fd.set(k, v);
    return fd;
  };

  const runPreview = () =>
    startTransition(async () => {
      setDone(false);
      const r = await previewImport(null, formData());
      setMessage(r.ok ? null : r.message);
      setPreview(r.ok ? (r.data ?? null) : null);
    });

  const applicable = preview ? preview.summary.ok + preview.summary.warn : 0;
  const runConfirm = () =>
    startTransition(async () => {
      const r = await confirmImport(null, formData({ expected_count: String(applicable) }));
      if (!r.ok) {
        setMessage(r.message);
        return;
      }
      toast.success(r.message);
      setMessage(null);
      setDone(true);
      router.refresh();
    });

  return (
    <div className="flex flex-col gap-4">
      <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5">
        <h2 className="text-section-title">② 작성한 파일 올리기</h2>
        <div className="flex flex-wrap items-end gap-3">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium">엑셀 파일 (xlsx, 1MB 이하)</span>
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                id="import-file"
                name="file"
                type="file"
                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                className="sr-only"
                onChange={(e) => {
                  setFile(e.target.files?.[0] ?? null);
                  setPreview(null);
                  setMessage(null);
                  setDone(false);
                }}
              />
              <Label
                htmlFor="import-file"
                className={buttonVariants({ variant: "outline" }) + " cursor-pointer"}
              >
                <Upload aria-hidden /> 파일 선택
              </Label>
              <span className="max-w-72 truncate text-[13px] text-muted-foreground" aria-live="polite">
                {file ? file.name : "선택한 파일 없음"}
              </span>
            </div>
          </div>
          <Button onClick={runPreview} disabled={!file || pending}>
            {pending && !preview ? "검사 중…" : "미리보기"}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">미리보기는 DB에 아무것도 저장하지 않습니다.</p>
      </section>

      {message && (
        <Alert variant="destructive">
          <AlertDescription>{message}</AlertDescription>
        </Alert>
      )}

      {preview && (
        <section className="flex flex-col gap-3 rounded-lg border border-border bg-card p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-section-title">③ 미리보기 확인 후 확정</h2>
            <div className="flex flex-wrap gap-2 text-sm" data-testid="import-summary">
              <Badge variant="outline">전체 {preview.summary.total}행</Badge>
              <Badge className={STATUS.OK.className}>정상 {preview.summary.ok}</Badge>
              <Badge className={STATUS.WARN.className}>경고 {preview.summary.warn}</Badge>
              <Badge className={STATUS.ERROR.className}>오류 {preview.summary.error}</Badge>
            </div>
          </div>
          <div className="overflow-x-auto rounded-lg border border-border bg-card">
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left">
                <tr>
                  <th className="px-3 py-2 font-medium">행</th>
                  <th className="px-3 py-2 font-medium">성명</th>
                  <th className="px-3 py-2 font-medium">상태</th>
                  <th className="px-3 py-2 font-medium">사유·안내</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((r) => (
                  <tr key={r.rowNo} className="border-t align-top" data-status={r.status}>
                    <td className="px-3 py-2 tabular-nums">{r.rowNo}</td>
                    <td className="px-3 py-2">{r.name || "-"}</td>
                    <td className="px-3 py-2">
                      <span className={cn("rounded px-1.5 py-0.5 text-xs font-semibold", STATUS[r.status].className)}>
                        {STATUS[r.status].label}
                      </span>
                    </td>
                    <td className="px-3 py-2">
                      <ul className="flex flex-col gap-0.5">
                        {r.errors.map((m) => (
                          <li key={m} className="text-destructive">
                            {m}
                          </li>
                        ))}
                        {r.warnings.map((m) => (
                          <li key={m} className="text-warning">
                            {m}
                          </li>
                        ))}
                        {r.notes.map((m) => (
                          <li key={m} className="text-muted-foreground">
                            {m}
                          </li>
                        ))}
                      </ul>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {done ? (
            <p className="text-sm font-medium text-success">
              반영했습니다. 위원 명부에서 확인하세요.
            </p>
          ) : (
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={runConfirm} disabled={pending || applicable === 0}>
                {pending ? "반영 중…" : `정상·경고 ${applicable}행 반영`}
              </Button>
              <span className="text-sm text-muted-foreground">
                오류 {preview.summary.error}행은 반영하지 않습니다. 고친 뒤 그 행만 다시 올리면 됩니다.
              </span>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
