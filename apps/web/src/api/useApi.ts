import { useEffect, useState } from "react";
import type { ZodType } from "zod";
import { fetchApi } from "./client";

export function useApi<T>(path: string, schema: ZodType<T>) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchApi(path, schema)
      .then((result) => {
        if (!controller.signal.aborted) setData(result);
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setError(reason instanceof Error ? reason.message : "Unbekannter Fehler");
        }
      });
    return () => controller.abort();
  }, [path, schema]);

  return { data, error, loading: !data && !error };
}
