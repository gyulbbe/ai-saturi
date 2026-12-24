import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://gyulbbe.github.io",
  base: "/ai-saturi",
  trailingSlash: "always",
  build: { format: "directory" },
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
    // 작은 글꼴 조각이 CSS 안에 박히면 쓰지 않는 쪽에서도 받게 되므로 늘 파일로 둔다.
    build: { assetsInlineLimit: (file) => (/\.woff2?$/.test(file) ? false : undefined) },
  },
});
