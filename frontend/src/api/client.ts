export interface ApiError extends Error {
  status?: number;
}

const TOKEN_KEY = "secureheal_token";

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest<T = any>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const resp = await fetch(path, {
    ...options,
    headers,
  });

  const text = await resp.text();
  let data: any = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }

  if (!resp.ok) {
    const err: ApiError = new Error(
      (data && (data.detail || data.message)) || `HTTP ${resp.status}`
    );
    err.status = resp.status;
    throw err;
  }
  return data as T;
}

export function subscribeEvents(
  onEvent: (evt: { id?: number; type: string; payload: any; timestamp?: string }) => void
): () => void {
  const token = getStoredToken();
  if (!token) return () => {};
  const url = `/api/events?token=${encodeURIComponent(token)}`;
  const es = new EventSource(url);

  const eventNames = [
    "connected",
    "monitoring.metric",
    "incident.created",
    "workflow.phase",
    "workflow.updated",
    "agent.started",
    "agent.activity",
    "twin.created",
    "twin.destroyed",
    "approval.decided",
    "deployment.completed",
    "rollback.executed",
    "rollback.completed",
  ];

  for (const name of eventNames) {
    es.addEventListener(name, (raw: MessageEvent) => {
      try {
        const parsed = JSON.parse(raw.data);
        onEvent({
          id: parsed.id,
          type: parsed.type || name,
          payload: parsed.payload ?? parsed,
          timestamp: parsed.timestamp,
        });
      } catch {
        // ignore parse errors on keepalive
      }
    });
  }

  return () => es.close();
}
