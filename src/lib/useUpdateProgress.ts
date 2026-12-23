import { useSyncExternalStore } from 'react';
import { getUpdateProgress, subscribeUpdateProgress, type UpdateProgress } from './updater';

/* 订阅当前更新进度：更新弹层和后台静默更新共用同一份状态 */
export function useUpdateProgress(): UpdateProgress {
  return useSyncExternalStore(subscribeUpdateProgress, getUpdateProgress, getUpdateProgress);
}