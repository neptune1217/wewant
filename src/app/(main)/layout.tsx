import { AppSidebar } from "@/components/layout/app-sidebar";
import { CommandPalette } from "@/components/layout/command-palette";
import { ShellProvider } from "@/components/layout/shell-context";
import { TopBar } from "@/components/layout/top-bar";
import { loadNotifications } from "@/lib/notifications";
import { isAdmin, requireUser } from "@/lib/permissions";

/** 로그인 후 공통 화면 틀: 왼쪽 사이드바 + 상단 바(위치·통합 검색·알림·사용자) + 본문 */
export default async function MainLayout({ children }: LayoutProps<"/">) {
  const user = await requireUser();
  const admin = isAdmin(user);
  const notifications = await loadNotifications(user);

  return (
    <ShellProvider>
      <div className="flex min-h-screen w-full">
        <AppSidebar isAdmin={admin} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            user={{ name: user.name, deptName: user.deptName, authName: user.authName, isAdmin: admin }}
            notifications={notifications}
          />
          <main id="main" className="mx-auto w-full max-w-[1440px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
            {children}
          </main>
        </div>
      </div>
      <CommandPalette isAdmin={admin} />
    </ShellProvider>
  );
}
