import type { Metadata } from "next";
import Link from "next/link";
import { logoutAction } from "@/app/logout-action";
import { Button } from "@/components/ui/button";
import { AuthShell } from "@/components/layout/auth-shell";
import { requireUser } from "@/lib/permissions";
import { ChangePasswordForm } from "./change-password-form";

export const metadata: Metadata = { title: "비밀번호 변경 | 춘천시 위원회·위원 통합관리" };

export default async function ChangePasswordPage() {
  const user = await requireUser({ allowPendingPasswordChange: true });

  return (
    <AuthShell
      title="비밀번호 변경"
      description={
        user.mustChangePw
          ? `${user.name}님, 처음 로그인하셨습니다. 계속하려면 비밀번호를 바꿔 주세요.`
          : "새 비밀번호를 입력하세요. 바꾸면 다른 기기의 로그인은 끊어집니다."
      }
    >
      <div className="flex flex-col gap-4">
        <ChangePasswordForm />
        <div className="flex justify-between text-sm">
          {!user.mustChangePw ? (
            <Link href="/me" className="text-muted-foreground underline-offset-4 hover:text-brand hover:underline">
              취소
            </Link>
          ) : (
            <span />
          )}
          <form action={logoutAction}>
            <Button type="submit" variant="link" size="sm" className="h-auto p-0 text-muted-foreground">
              로그아웃
            </Button>
          </form>
        </div>
      </div>
    </AuthShell>
  );
}
