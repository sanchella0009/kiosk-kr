export type WsClientInfo = {
  kioskId: string;
  isTauri: boolean;
  screen: string | null;
  connectedAt: string;
};

const getWsBaseUrl = (): string | null => {
  const broadcastUrl = process.env.WS_BROADCAST_URL;
  if (!broadcastUrl) return null;
  return broadcastUrl.replace(/\/broadcast\/?$/, "");
};

export const broadcastRefresh = async () => {
  const url = process.env.WS_BROADCAST_URL;
  if (!url) return;
  try {
    await fetch(url, { method: "POST" });
  } catch {
    // ignore broadcast errors
  }
};

export const sendKioskCommand = async (
  kioskId: string,
  action: "exit" | "reload"
): Promise<{ ok: boolean; delivered: number }> => {
  const url = process.env.WS_BROADCAST_URL;
  if (!url) return { ok: false, delivered: 0 };
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ type: "command", kioskId, action }),
      cache: "no-store",
    });
    if (!res.ok) return { ok: false, delivered: 0 };
    const data = (await res.json()) as { ok?: boolean; delivered?: number };
    return { ok: Boolean(data.ok), delivered: Number(data.delivered ?? 0) };
  } catch {
    return { ok: false, delivered: 0 };
  }
};

export const getConnectedWsClients = async (): Promise<WsClientInfo[]> => {
  const base = getWsBaseUrl();
  if (!base) return [];
  try {
    const res = await fetch(`${base}/clients`, { cache: "no-store" });
    if (!res.ok) return [];
    const data = (await res.json()) as { clients?: WsClientInfo[] };
    return Array.isArray(data.clients) ? data.clients : [];
  } catch {
    return [];
  }
};
