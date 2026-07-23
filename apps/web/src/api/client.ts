import { z, type ZodType } from "zod";

const baseUrl = import.meta.env.VITE_API_BASE_URL || "/api/v1";

export async function fetchApi<T>(path: string, schema: ZodType<T>, init?: RequestInit): Promise<T> {
  const response = await fetch(`${baseUrl}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      accept: "application/json",
      ...(init?.body ? { "content-type": "application/json" } : {}),
      ...init?.headers
    }
  });
  const json: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    const parsed = z.object({
      error: z.object({ message: z.string() })
    }).safeParse(json);
    throw new Error(parsed.success ? parsed.data.error.message : `API-Fehler ${response.status}`);
  }
  return schema.parse(json);
}
