import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getCurrentUser } from "@/lib/permissions";
import { LoginForm } from "./login-form";

export const metadata: Metadata = { title: "로그인 | 춘천시 위원회·위원 통합관리" };

const EXPIRED_MESSAGE: Record<string, string> = {
  idle: "30분 동안 사용하지 않아 자동으로 로그아웃되었습니다. 다시 로그인하세요.",
  max: "로그인한 지 8시간이 지나 자동으로 로그아웃되었습니다. 다시 로그인하세요.",
};

export default async function LoginPage({ searchParams }: PageProps<"/login">) {
  // 이미 로그인한 사용자는 홈으로 (비밀번호 변경이 필요하면 홈에서 변경 화면으로 이동)
  if (await getCurrentUser()) redirect("/");
  const expired = (await searchParams).expired;
  const notice = typeof expired === "string" ? EXPIRED_MESSAGE[expired] : undefined;

  return (
    <main className="flex flex-1 items-center justify-center bg-muted/40 px-4 py-16">
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle className="text-xl">위원회·위원 통합관리</CardTitle>
          <CardDescription>춘천시청 담당자 계정으로 로그인하세요.</CardDescription>
        </CardHeader>
        <CardContent>
          {notice && (
            <p role="status" className="mb-4 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-100">
              {notice}
            </p>
          )}
          <LoginForm />
          <p className="mt-6 text-xs text-muted-foreground">
            계정 발급·비밀번호 초기화는 총괄담당자에게 요청하세요. (프로토타입 · 가상 데이터)
          </p>
        </CardContent>
      </Card>
    </main>
  );
}
