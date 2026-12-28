import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocket, WebSocketServer } from 'ws';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      return res.status(400).json({ error: 'Invalid JSON request body.' });
    }
    return next(err);
  });

  app.get('/api/health', (_req, res) => {
    const aiConfigured = Boolean(getGeminiClient());
    res.json({ ok: true, app: 'VECTOR MASTER', version: '1.0.0', aiConfigured });
  });

  app.post('/api/ai/assist', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'AI Assistant requires GEMINI_API_KEY in Settings > Secrets. Offline vector editing remains fully functional.',
        });
      }

      const { mode, prompt, selectedTool, documentContext } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'A prompt string is required.' });
      }

      const safeMode = typeof mode === 'string' ? mode : 'general';
      const systemInstruction = [
        'You are the built-in Design Assistant for VECTOR MASTER (v1.0), a professional vector graphics and illustration application.',
        'Provide clear, practical, beginner-friendly graphic design advice, palette recommendations (hex codes), font pairings, layout guidance, or step-by-step tool instructions.',
        'Keep responses concise, structured, and immediately actionable inside the vector editor.',
      ].join(' ');

      const contextText = [
        `Task mode: ${safeMode}`,
        selectedTool ? `Active tool: ${selectedTool}` : '',
        documentContext ? `Document summary: ${JSON.stringify(documentContext).slice(0, 800)}` : '',
        `User request: ${prompt.slice(0, 1500)}`,
      ]
        .filter(Boolean)
        .join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: contextText,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              summary: { type: Type.STRING, description: 'Clear concise response for the designer.' },
              steps: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
                description: 'Step-by-step actions the user can take in VECTOR MASTER.',
              },
              palettes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    colors: { type: Type.ARRAY, items: { type: Type.STRING } },
                  },
                },
                description: 'Optional recommended hex color palettes.',
              },
              fonts: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    heading: { type: Type.STRING },
                    body: { type: Type.STRING },
                    reason: { type: Type.STRING },
                  },
                },
              },
            },
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(raw);
      } catch {
        parsed = { summary: raw, steps: [], palettes: [], fonts: [] };
      }
      return res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'AI request failed.';
      return res.status(500).json({ error: message });
    }
  });

  app.post('/api/ai/generate-vector', async (req, res) => {
    try {
      const ai = getGeminiClient();
      if (!ai) {
        return res.status(503).json({
          error: 'Text-to-Vector requires GEMINI_API_KEY in Settings > Secrets. Offline vector drawing remains fully functional.',
        });
      }

      const { prompt, artboardWidth = 800, artboardHeight = 600 } = req.body ?? {};
      if (!prompt || typeof prompt !== 'string') {
        return res.status(400).json({ error: 'A vector description prompt is required.' });
      }
      const safeW = Number.isFinite(Number(artboardWidth)) ? Math.max(100, Math.min(10000, Math.round(Number(artboardWidth)))) : 800;
      const safeH = Number.isFinite(Number(artboardHeight)) ? Math.max(100, Math.min(10000, Math.round(Number(artboardHeight)))) : 600;

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: `Generate a clean, multi-layered geometric vector graphic inside a ${safeW}x${safeH} canvas for: "${prompt.slice(0, 600)}"`,
        config: {
          systemInstruction:
            'You are a precision vector illustration generator. Output clean geometric shapes and SVG path strings (`M`, `L`, `C`, `Q`, `Z`) with balanced colors, crisp hierarchy, and coordinates centered within the target artboard dimensions.',
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              shapes: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    name: { type: Type.STRING },
                    type: { type: Type.STRING, description: 'One of: rect, ellipse, polygon, path, text' },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    width: { type: Type.NUMBER },
                    height: { type: Type.NUMBER },
                    rx: { type: Type.NUMBER },
                    d: { type: Type.STRING, description: 'SVG path data in local 0..width x 0..height coordinates if type is path' },
                    text: { type: Type.STRING },
                    fontSize: { type: Type.NUMBER },
                    fill: { type: Type.STRING },
                    stroke: { type: Type.STRING },
                    strokeWidth: { type: Type.NUMBER },
                    opacity: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        },
      });

      const raw = (response.text ?? '{}').trim();
      let parsed: Record<string, unknown>;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return res.status(502).json({ error: 'Could not parse generated vector geometry.' });
      }
      return res.json(parsed);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Vector generation failed.';
      return res.status(500).json({ error: message });
    }
  });

  app.use('/api', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true, maxPayload: 5 * 1024 * 1024 });

  interface ServerPeer {
    id: string;
    name: string;
    color: string;
    ws: WebSocket;
    isAlive: boolean;
    lastSeenAt: number;
    msgWindowStart: number;
    msgCountInWindow: number;
  }
  interface CollabRoom {
    peers: Map<string, ServerPeer>;
    doc: Record<string, unknown> | null;
    updatedAt: number;
  }
  const rooms = new Map<string, CollabRoom>();
  const MAX_ROOMS = 64;
  const MAX_PEERS_PER_ROOM = 20;
  const MAX_MSGS_PER_SEC = 60;
  const MAX_DOC_OBJECTS = 20000;
  const HEARTBEAT_MS = 25_000;
  const requiredToken = (process.env.COLLAB_ACCESS_TOKEN || '').trim();
  const allowedOrigins = (process.env.COLLAB_ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const sanitizeRoomId = (raw: string | null): string => {
    const cleaned = (raw || 'default').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 32);
    return cleaned || 'default';
  };

  const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
  const stripDangerousKeys = (value: unknown, depth = 0): unknown => {
    if (depth > 16 || value === null || typeof value !== 'object') return value;
    if (Array.isArray(value)) return value.map((item) => stripDangerousKeys(item, depth + 1));
    const clean: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (DANGEROUS_KEYS.has(k)) continue;
      clean[k] = stripDangerousKeys(v, depth + 1);
    }
    return clean;
  };

  const clampCoord = (val: unknown): number => {
    const n = Number(val);
    if (!Number.isFinite(n)) return 0;
    return Math.max(-100_000, Math.min(100_000, Math.round(n * 10) / 10));
  };

  const isRateLimited = (peer: ServerPeer): boolean => {
    const now = Date.now();
    if (now - peer.msgWindowStart >= 1000) {
      peer.msgWindowStart = now;
      peer.msgCountInWindow = 1;
      return false;
    }
    peer.msgCountInWindow += 1;
    return peer.msgCountInWindow > MAX_MSGS_PER_SEC;
  };

  const broadcast = (room: CollabRoom, payload: unknown, excludePeerId?: string) => {
    const serialized = JSON.stringify(payload);
    for (const [pid, peer] of room.peers) {
      if (excludePeerId && pid === excludePeerId) continue;
      if (peer.ws.readyState === WebSocket.OPEN) peer.ws.send(serialized);
    }
  };

  const heartbeatInterval = setInterval(() => {
    for (const [rid, room] of rooms) {
      for (const [pid, peer] of room.peers) {
        if (!peer.isAlive) {
          peer.ws.terminate();
          room.peers.delete(pid);
          broadcast(room, { type: 'peer:left', peerId: pid });
          continue;
        }
        peer.isAlive = false;
        if (peer.ws.readyState === WebSocket.OPEN) {
          peer.ws.ping();
        }
      }
      if (room.peers.size === 0) rooms.delete(rid);
    }
  }, HEARTBEAT_MS);
  heartbeatInterval.unref?.();

  server.on('upgrade', (req, socket, head) => {
    try {
      const reqUrl = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      if (reqUrl.pathname !== '/api/collab') return;
      if (allowedOrigins.length > 0) {
        const origin = typeof req.headers.origin === 'string' ? req.headers.origin : '';
        if (!origin || !allowedOrigins.includes(origin)) {
          socket.write('HTTP/1.1 403 Forbidden\r\n\r\n');
          socket.destroy();
          return;
        }
      }
      if (requiredToken) {
        const supplied = reqUrl.searchParams.get('token') || '';
        if (supplied !== requiredToken) {
          socket.write('HTTP/1.1 401 Unauthorized\r\n\r\n');
          socket.destroy();
          return;
        }
      }
      wss.handleUpgrade(req, socket, head, (ws) => {
        wss.emit('connection', ws, req, reqUrl);
      });
    } catch {
      socket.destroy();
    }
  });

  wss.on('connection', (ws: WebSocket, _req: http.IncomingMessage, reqUrl: URL) => {
    const roomId = sanitizeRoomId(reqUrl.searchParams.get('room'));
    let joinedPeerId: string | null = null;
    let currentPeer: ServerPeer | null = null;

    ws.on('pong', () => {
      if (currentPeer) {
        currentPeer.isAlive = true;
        currentPeer.lastSeenAt = Date.now();
      }
    });

    ws.on('message', (data) => {
      try {
        const msg = JSON.parse(String(data)) as Record<string, unknown>;
        const msgType = typeof msg.type === 'string' ? msg.type : '';

        if (msgType === 'join') {
          if (!rooms.has(roomId) && rooms.size >= MAX_ROOMS) {
            ws.send(JSON.stringify({ type: 'error', message: 'Maximum active rooms reached.' }));
            ws.close(1013, 'Room limit reached');
            return;
          }
          let room = rooms.get(roomId);
          if (!room) {
            room = { peers: new Map(), doc: null, updatedAt: Date.now() };
            rooms.set(roomId, room);
          }
          if (room.peers.size >= MAX_PEERS_PER_ROOM) {
            ws.send(JSON.stringify({ type: 'error', message: 'Room is full.' }));
            ws.close(1013, 'Room full');
            return;
          }
          const peerId = String(msg.peerId || `p_${Date.now()}`).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 48) || `p_${Date.now()}`;
          const name = String(msg.name || 'Designer').trim().slice(0, 40) || 'Designer';
          const colorRaw = String(msg.color || '#38bdf8').trim();
          const color = /^#[0-9a-fA-F]{3,8}$/.test(colorRaw) ? colorRaw : '#38bdf8';
          const now = Date.now();
          const peer: ServerPeer = {
            id: peerId,
            name,
            color,
            ws,
            isAlive: true,
            lastSeenAt: now,
            msgWindowStart: now,
            msgCountInWindow: 0,
          };
          joinedPeerId = peerId;
          currentPeer = peer;
          room.peers.set(peerId, peer);
          room.updatedAt = now;

          const peerList = Array.from(room.peers.values()).map((p) => ({
            id: p.id,
            name: p.name,
            color: p.color,
            lastSeenAt: p.lastSeenAt,
          }));
          ws.send(JSON.stringify({ type: 'welcome', roomId, peers: peerList, doc: room.doc }));
          broadcast(
            room,
            { type: 'peer:joined', peer: { id: peer.id, name: peer.name, color: peer.color, lastSeenAt: peer.lastSeenAt } },
            peerId
          );
          return;
        }

        const room = rooms.get(roomId);
        if (!room || !joinedPeerId || !currentPeer) return;
        currentPeer.isAlive = true;
        currentPeer.lastSeenAt = Date.now();
        if (isRateLimited(currentPeer)) {
          ws.send(JSON.stringify({ type: 'error', message: 'Rate limit exceeded. Slow down updates.' }));
          return;
        }

        if (msgType === 'request:sync') {
          ws.send(JSON.stringify({ type: 'doc:sync', peerId: 'server', doc: room.doc }));
        } else if (msgType === 'cursor:move') {
          broadcast(
            room,
            { type: 'cursor:move', peerId: joinedPeerId, x: clampCoord(msg.x), y: clampCoord(msg.y) },
            joinedPeerId
          );
        } else if (msgType === 'doc:sync' && msg.doc && typeof msg.doc === 'object') {
          const sanitizedDoc = stripDangerousKeys(msg.doc) as Record<string, unknown>;
          const objMap = sanitizedDoc.objects;
          if (objMap && typeof objMap === 'object' && Object.keys(objMap).length > MAX_DOC_OBJECTS) {
            ws.send(JSON.stringify({ type: 'error', message: 'Document exceeds collaboration object limit.' }));
            return;
          }
          room.doc = sanitizedDoc;
          room.updatedAt = Date.now();
          broadcast(room, { type: 'doc:sync', peerId: joinedPeerId, doc: room.doc }, joinedPeerId);
        } else if (msgType === 'obj:upsert' && msg.object && typeof msg.object === 'object') {
          const obj = stripDangerousKeys(msg.object) as Record<string, unknown>;
          if (typeof obj.id !== 'string' || !obj.id || obj.id.length > 96 || DANGEROUS_KEYS.has(obj.id)) return;
          if (room.doc && typeof room.doc.objects === 'object' && room.doc.objects !== null) {
            const objects = room.doc.objects as Record<string, unknown>;
            if (Object.keys(objects).length < MAX_DOC_OBJECTS || Object.prototype.hasOwnProperty.call(objects, obj.id)) {
              objects[obj.id] = obj;
              room.updatedAt = Date.now();
            }
          }
          broadcast(room, { type: 'obj:upsert', peerId: joinedPeerId, object: obj }, joinedPeerId);
        } else if (msgType === 'obj:delete' && typeof msg.objectId === 'string') {
          if (!msg.objectId || msg.objectId.length > 96 || DANGEROUS_KEYS.has(msg.objectId)) return;
          if (room.doc && typeof room.doc.objects === 'object' && room.doc.objects !== null) {
            delete (room.doc.objects as Record<string, unknown>)[msg.objectId];
            room.updatedAt = Date.now();
          }
          broadcast(room, { type: 'obj:delete', peerId: joinedPeerId, objectId: msg.objectId }, joinedPeerId);
        }
      } catch {
        // Ignore malformed frame
      }
    });

    ws.on('close', () => {
      if (!joinedPeerId) return;
      const room = rooms.get(roomId);
      if (!room) return;
      room.peers.delete(joinedPeerId);
      broadcast(room, { type: 'peer:left', peerId: joinedPeerId });
      if (room.peers.size === 0) rooms.delete(roomId);
    });
  });

  server.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`VECTOR MASTER server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
