import type { Metadata } from "next";
import localFont from "next/font/local";
import { Toaster } from "@/components/ui/sonner";
import "./globals.css";

// 시청 내부망에서 운영하므로 외부 글꼴 서버(Google Fonts·CDN)를 쓰지 않는다.
// Pretendard(OFL 1.1, src/app/fonts/Pretendard-LICENSE.txt) 가변 글꼴 파일을 프로젝트 안에 두고 직접 제공한다.
const pretendard = localFont({
  src: "./fonts/PretendardVariable.woff2",
  weight: "45 920",
  display: "swap",
  variable: "--font-pretendard",
});

export const metadata: Metadata = {
  title: "춘천시 위원회·위원 통합관리",
  description: "춘천시 위원회와 위원 정보를 통합 관리하는 시스템 (프로토타입, 가상 데이터)",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ko" className={`${pretendard.variable} h-full font-sans antialiased`}>
      <body className="flex min-h-full flex-col bg-background text-foreground">
        {children}
        <Toaster position="top-center" />
      </body>
    </html>
  );
}
