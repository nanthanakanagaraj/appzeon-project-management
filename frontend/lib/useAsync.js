"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Runs an async loader, tracks loading/error, ignores stale responses, and exposes reload(). */
export default function useAsync(loader, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: null });
  const callId = useRef(0);

  const reload = useCallback(async () => {
    const id = ++callId.current;
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      const data = await loader();
      if (id === callId.current) setState({ data, loading: false, error: null });
    } catch (error) {
      if (id === callId.current) setState((s) => ({ ...s, loading: false, error }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);

  useEffect(() => {
    reload();
  }, [reload]);

  return { ...state, reload };
}

export const isAccessError = (error) => [403, 404].includes(error?.response?.status);
