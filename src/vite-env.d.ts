/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly MIAODA_CLIENT_BASE_PATH: string;
}

/** 构建时由 vite.config.ts 注入的版本戳（年月日时分，12 位），热更新比新旧用 */
declare const __BUILD_VERSION__: string;

/** 构建时由 vite.config.ts 注入的版本号（读 package.json 的 version，如 1.2.0） */
declare const __APP_VERSION__: string;