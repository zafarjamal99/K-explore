import { useEffect, useState } from 'react';
import { apiData } from '../services/api';

type ApiResult<T> =
  | { status: 'idle' | 'loading' | 'error'; data?: undefined }
  | { status: 'ready'; data: T };

export function useApiData<T>(path: string | null) {
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<{ path: string; attempt: number; result: ApiResult<T> }>();

  useEffect(() => {
    if (!path) return;
    const controller = new AbortController();
    apiData<T>(path, { signal: controller.signal }).then((data) => {
      if (!controller.signal.aborted) setState({ path, attempt, result: { status: 'ready', data } });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ path, attempt, result: { status: 'error' } });
    });
    return () => controller.abort();
  }, [path, attempt]);

  const result: ApiResult<T> = !path ? { status: 'idle' } :
    state?.path === path && state.attempt === attempt ? state.result : { status: 'loading' };
  return { ...result, retry: () => setAttempt((previous) => previous + 1) };
}
