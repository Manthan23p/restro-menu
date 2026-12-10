"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_UNAUTHORIZED_EVENT, api } from "./api";
import type { Session } from "./types";

export type SessionState = { status: "checking" } | { status: "ok"; session: Session } | { status: "signed-out" };

/**
 * Who is signed in to the back office (admin or staff), from the HttpOnly session cookie via /api/admin/auth/me.
 * Any 401 from a back-office call (link regenerated, user deactivated, session expired) flips this to signed-out.
 */
export function useSession() {
  const [state, setState] = useState<SessionState>({ status: "checking" });

  const refresh = useCallback(async () => {
    try {
      setState({ status: "ok", session: await api.get<Session>("/api/admin/auth/me") });
    } catch {
      setState({ status: "signed-out" });
    }
  }, []);

  useEffect(() => {
    const first = setTimeout(() => void refresh(), 0);
    const onUnauthorized = () => setState({ status: "signed-out" });
    window.addEventListener(ADMIN_UNAUTHORIZED_EVENT, onUnauthorized);
    return () => {
      clearTimeout(first);
      window.removeEventListener(ADMIN_UNAUTHORIZED_EVENT, onUnauthorized);
    };
  }, [refresh]);

  return { state, refresh };
}

export async function signOut() {
  try {
    await api.post("/api/admin/auth/logout");
  } catch {
    /* the cookie is cleared server-side; nothing else to do */
  }
}
