"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { DATA_CHANGED_EVENT, api, errorMessage, listenForDataChanges } from "./api";

interface ApiState<T> {
  path: string | null;
  data?: T;
  error?: string;
}

/**
 * GET a JSON endpoint and keep it live: it reloads right after any change made in this browser (this tab or another),
 * when the tab is looked at again, and optionally on a timer while the tab is visible (for changes made on other
 * devices). Reloading replaces the data in place; `loading` is true only until the first response for the path.
 */
export function useApi<T>(path: string | null, opts: { pollMs?: number } = {}) {
  const [state, setState] = useState<ApiState<T>>({ path: null });
  const latestPath = useRef(path);

  useEffect(() => {
    latestPath.current = path;
  }, [path]);

  const reload = useCallback(async () => {
    if (!path) return;
    try {
      const data = await api.get<T>(path);
      if (latestPath.current === path) setState({ path, data });
    } catch (e) {
      if (latestPath.current === path) setState((s) => ({ path, data: s.path === path ? s.data : undefined, error: errorMessage(e) }));
    }
  }, [path]);

  useEffect(() => {
    if (!path) return;
    const first = setTimeout(() => void reload(), 0);
    const timer = opts.pollMs
      ? setInterval(() => {
          if (document.visibilityState === "visible") void reload();
        }, opts.pollMs)
      : undefined;

    listenForDataChanges();
    let soon: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      clearTimeout(soon);
      soon = setTimeout(() => void reload(), 150); // one reload for a burst of changes
    };
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(first);
      clearTimeout(soon);
      if (timer) clearInterval(timer);
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [path, reload, opts.pollMs]);

  const current = state.path === path;
  return {
    data: current ? state.data : undefined,
    error: current ? state.error : undefined,
    loading: !!path && (!current || (state.data === undefined && !state.error)),
    reload,
    setData: (data: T) => setState({ path, data }),
  };
}
