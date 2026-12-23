/** 版本号（读 package.json 的 version，构建时由 vite 注入），如 1.2.3 */
export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' ? __APP_VERSION__ : '1.2.3';

/** 构建版本戳（年月日时分，12 位），热更新比新旧用，如 202612231430 */
export const BUILD_STAMP: string =
  typeof __BUILD_VERSION__ !== 'undefined' ? __BUILD_VERSION__ : '';

/** 把 12 位构建戳排成好读的时间：202612231430 → 2026-12-23 14:30 */
export function formatBuildStamp(stamp: string = BUILD_STAMP): string {
  if (!/^\d{12}$/.test(stamp)) return stamp;
  return `${stamp.slice(0, 4)}-${stamp.slice(4, 6)}-${stamp.slice(6, 8)} ${stamp.slice(8, 10)}:${stamp.slice(10, 12)}`;
}