import type { CapacitorConfig } from "@capacitor/cli";
import { loadEnv } from "vite";

// server.url 从 apps/web/.env 的 CAPACITOR_SERVER_URL 读取（本地配置，不入库）
const env = loadEnv(process.cwd(), process.cwd(), "CAPACITOR_");

const config: CapacitorConfig = {
  appId: "top.yuniun.justlife",
  appName: "生活而已",
  webDir: "dist",
  server: {
    // 壳内直接加载线上站点，登录 Cookie、图片上传、定位保持与网页一致
    url: env.CAPACITOR_SERVER_URL ?? "https://www.example.com:8080",
  },
};

export default config;
