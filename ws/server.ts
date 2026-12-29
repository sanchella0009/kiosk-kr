import http from "http";
import { WebSocketServer, WebSocket } from "ws";

const PORT = Number(process.env.WS_PORT ?? "3001");

type ClientMeta = {
  kioskId: string;
  isTauri: boolean;
  screen: string | null;
  connectedAt: string;
};

const clientMeta = new Map<WebSocket, ClientMeta>();

const wss = new WebSocketServer({ noServer: true });

const broadcast = (message: string) => {
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  }
};

const sendToKiosk = (kioskId: string, payload: string): number => {
  let delivered = 0;
  for (const client of wss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    const meta = clientMeta.get(client);
    if (meta && meta.kioskId === kioskId) {
      client.send(payload);
      delivered += 1;
    }
  }
  return delivered;
};

const getLiveClients = (): ClientMeta[] => {
  const byId = new Map<string, ClientMeta>();
  for (const client of wss.clients) {
    if (client.readyState !== WebSocket.OPEN) continue;
    const meta = clientMeta.get(client);
    if (meta?.kioskId) {
      const existing = byId.get(meta.kioskId);
      // Prefer Tauri metadata if both somehow exist
      if (!existing || (meta.isTauri && !existing.isTauri)) {
        byId.set(meta.kioskId, meta);
      }
    }
  }
  return Array.from(byId.values());
};

const server = http.createServer((req, res) => {
  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ ok: true, clients: wss.clients.size }));
    return;
  }

  if (req.url === "/clients" && req.method === "GET") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ clients: getLiveClients() }));
    return;
  }

  if (req.url === "/broadcast" && req.method === "POST") {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk.toString();
    });
    req.on("end", () => {
      const trimmed = body.trim();
      if (trimmed) {
        try {
          const parsed = JSON.parse(trimmed) as {
            type?: string;
            action?: string;
            kioskId?: string;
          };
          if (parsed.type === "command" && parsed.kioskId && parsed.action) {
            const payload = JSON.stringify({
              type: "command",
              action: parsed.action,
              kioskId: parsed.kioskId,
            });
            const delivered = sendToKiosk(parsed.kioskId, payload);
            res.writeHead(200, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ ok: true, delivered }));
            return;
          }
        } catch {
          // Non-JSON body -> fallback to standard refresh broadcast
        }
      }

      broadcast("refresh");
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
    return;
  }

  res.writeHead(404);
  res.end();
});

server.on("upgrade", (request, socket, head) => {
  wss.handleUpgrade(request, socket, head, (ws) => {
    wss.emit("connection", ws, request);
  });
});

wss.on("connection", (ws) => {
  ws.send("connected");

  ws.on("message", (raw) => {
    try {
      const data = JSON.parse(raw.toString()) as {
        type?: string;
        kioskId?: string;
        isTauri?: boolean;
        screen?: string | null;
      };
      if (data.type === "hello" && typeof data.kioskId === "string" && data.kioskId.trim()) {
        clientMeta.set(ws, {
          kioskId: data.kioskId.trim(),
          isTauri: Boolean(data.isTauri),
          screen: typeof data.screen === "string" ? data.screen : null,
          connectedAt: new Date().toISOString(),
        });
      }
    } catch {
      // Ignore non-JSON messages
    }
  });

  ws.on("close", () => {
    clientMeta.delete(ws);
  });
});

server.listen(PORT, () => {
  console.log(`WS server on :${PORT}`);
});
