import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // 운영 Docker 이미지를 작게 만들기 위해 실행에 필요한 파일만 모은다 (Dockerfile의 runner)
  output: "standalone",
  // Playwright 테스트 서버는 개발 서버와 겹치지 않게 다른 폴더(.next-e2e)를 쓴다 (playwright.config.ts)
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // 캐시 컴포넌트(cacheComponents)는 끈다.
  // 모든 화면이 로그인 후 사용자별로 보이는 내부 업무 시스템이라 요청마다 새로 만드는 방식이 단순하고 안전하다.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
