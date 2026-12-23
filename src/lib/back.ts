/** 当前最上层的「返回拦截」：有弹层/抽屉开着时，系统返回键先交给它处理 */
type BackHandler = () => boolean;

let current: BackHandler | null = null;

export function registerBackHandler(handler: BackHandler): () => void {
  current = handler;
  return () => {
    if (current === handler) current = null;
  };
}

export function handleBack(): boolean {
  if (!current) return false;
  try {
    return current();
  } catch {
    return false;
  }
}