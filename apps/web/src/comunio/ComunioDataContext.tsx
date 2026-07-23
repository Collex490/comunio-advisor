import { ComunioSyncStatusResponseSchema, ComunioSyncTriggerResponseSchema } from "@comunio/contracts";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { fetchApi } from "../api/client";
import { loadComunioBundle, type ComunioBundle } from "./comunio-data-loader";

export const REMOTE_SYNC_INTERVAL_MS = 180_000;
export type ComunioResourceKey = keyof ComunioBundle;
type ComunioDataState = {
  data: ComunioBundle | null;
  errors: Partial<Record<ComunioResourceKey, string>>;
  loading: boolean;
  refresh: () => Promise<void>;
  refreshRemote: () => Promise<void>;
};

const ComunioDataContext = createContext<ComunioDataState | null>(null);

export function ComunioDataProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<ComunioBundle | null>(null);
  const [errors, setErrors] = useState<Partial<Record<ComunioResourceKey, string>>>({});
  const [loading, setLoading] = useState(true);
  const refreshSequence = useRef(0);

  async function refresh() {
    const sequence = ++refreshSequence.current;
    setLoading(true);
    const result = await loadComunioBundle(true);
    if (sequence !== refreshSequence.current) return;
    setData((previous) => {
      if (!previous) return result.data;
      const merged = { ...previous } as Record<string, unknown>;
      (Object.keys(merged) as ComunioResourceKey[]).forEach((key) => {
        if (result.data[key] !== null) merged[key] = result.data[key];
      });
      return merged as ComunioBundle;
    });
    setErrors(result.errors);
    setLoading(false);
  }

  async function refreshRemote() {
    await fetchApi("/me/comunio/sync", ComunioSyncTriggerResponseSchema, { method: "POST" });
    await refresh();
  }

  async function refreshRemoteIfStale() {
    const latest = await fetchApi("/me/comunio/sync/latest", ComunioSyncStatusResponseSchema);
    const timestamp = latest.run?.finishedAt ?? latest.run?.startedAt;
    if (latest.run?.status === "success" && timestamp && Date.now() - Date.parse(timestamp) < REMOTE_SYNC_INTERVAL_MS) { await refresh(); return; }
    await refreshRemote();
  }

  useEffect(() => {
    let active = true;
    const sequence = ++refreshSequence.current;
    loadComunioBundle().then((result) => {
      if (!active || sequence !== refreshSequence.current) return;
      setData(result.data);
      setErrors(result.errors);
      setLoading(false);
    });
    const interval = window.setInterval(() => {
      if (document.visibilityState === "visible") void refreshRemoteIfStale().catch(() => refresh());
    }, REMOTE_SYNC_INTERVAL_MS);
    const onFocus = () => { if (document.visibilityState === "visible") void refreshRemoteIfStale().catch(() => refresh()); };
    window.addEventListener("focus", onFocus);
    return () => { active = false; window.clearInterval(interval); window.removeEventListener("focus", onFocus); };
  }, []);

  const value = useMemo(() => ({ data, errors, loading, refresh, refreshRemote }), [data, errors, loading]);
  return <ComunioDataContext.Provider value={value}>{children}</ComunioDataContext.Provider>;
}

export function useComunioData(): ComunioDataState {
  const value = useContext(ComunioDataContext);
  if (!value) throw new Error("useComunioData must be used inside ComunioDataProvider");
  return value;
}
