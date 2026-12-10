/**
 * 构建后注入微信小程序 AppID（AppID 不提交仓库）
 * - 从 VITE_WX_APPID 或 .env.production.local / .env.local / .env 读取
 * - 写入 dist/build/mp-weixin 与 dist/dev/mp-weixin 下的 project.config.json
 * - 未配置时只提示并跳过，不中断构建
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const PROJECT_CONFIG_PATHS = [
  "dist/build/mp-weixin/project.config.json",
  "dist/dev/mp-weixin/project.config.json",
];

const ENV_FILES = [".env.production.local", ".env.local", ".env"];

function parseEnvFile(file) {
  const result = {};
  const content = readFileSync(file, "utf8");
  for (const line of content.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    const index = trimmed.indexOf("=");
    if (index <= 0) {
      continue;
    }
    const key = trimmed.slice(0, index).trim();
    let value = trimmed.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    result[key] = value;
  }
  return result;
}

function resolveAppid() {
  if (process.env.VITE_WX_APPID) {
    return process.env.VITE_WX_APPID.trim();
  }
  for (const file of ENV_FILES) {
    if (!existsSync(file)) {
      continue;
    }
    const appid = parseEnvFile(file).VITE_WX_APPID;
    if (appid) {
      return appid.trim();
    }
  }
  return "";
}

const appid = resolveAppid();

if (!/^wx[0-9a-f]{16}$/i.test(appid)) {
  console.warn(
    "[mp-appid] 未找到合法的 VITE_WX_APPID（wx 开头的 18 位字符），跳过注入。\n" +
      "[mp-appid] 请在 frontend/.env.production.local 中配置后重新构建，或全局设置 VITE_WX_APPID。",
  );
  process.exit(0);
}

let patched = 0;
for (const relativePath of PROJECT_CONFIG_PATHS) {
  const file = path.resolve(process.cwd(), relativePath);
  if (!existsSync(file)) {
    continue;
  }
  const config = JSON.parse(readFileSync(file, "utf8"));
  config.appid = appid;
  writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`, "utf8");
  console.log(`[mp-appid] 已写入 ${relativePath}`);
  patched += 1;
}

if (patched === 0) {
  console.warn("[mp-appid] 未找到构建产物 project.config.json，请先执行小程序构建。");
}
