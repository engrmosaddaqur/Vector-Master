import { VectorDocument, VectorObject } from './types';

export interface CollabPeer {
  id: string;
  name: string;
  color: string;
  cursor?: { x: number; y: number };
  lastSeenAt: number;
}

export type CollabWireMessage =
  | { type: 'join'; roomId: string; peerId: string; name: string; color: string }
  | { type: 'welcome'; roomId: string; peers: CollabPeer[]; doc?: VectorDocument | null }
  | { type: 'peer:joined'; peer: CollabPeer }
  | { type: 'peer:left'; peerId: string }
  | { type: 'cursor:move'; peerId: string; x: number; y: number }
  | { type: 'obj:upsert'; peerId: string; object: VectorObject }
  | { type: 'obj:delete'; peerId: string; objectId: string }
  | { type: 'doc:sync'; peerId: string; doc: VectorDocument }
  | { type: 'error'; message: string };

const PEER_COLORS = ['#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#fb7185', '#f97316', '#2dd4bf'];

export function generateRoomId(): string {
  return `vm-${Math.random().toString(36).slice(2, 8)}`;
}

export function buildRoomShareUrl(roomId: string): string {
  if (typeof window === 'undefined') return `?room=${encodeURIComponent(roomId)}`;
  const url = new URL(window.location.href);
  url.searchParams.set('room', roomId);
  return url.toString();
}

export function buildCollabWsUrl(roomId: string): string {
  if (typeof window === 'undefined') return `ws://localhost:3000/api/collab?room=${encodeURIComponent(roomId)}`;
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/api/collab?room=${encodeURIComponent(roomId)}`;
}

export function pickPeerColor(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) | 0;
  return PEER_COLORS[Math.abs(hash) % PEER_COLORS.length];
}

/**
 * Pure idempotent object upsert helper protecting collaborative clients against
 * duplicate broadcasts or reconnection replays.
 */
export function applyIdempotentObjectUpsert(
  doc: VectorDocument,
  obj: VectorObject
): VectorDocument {
  if (!obj || !obj.id) return doc;
  const nextObjects = { ...doc.objects, [obj.id]: obj };
  return { ...doc, objects: nextObjects };
}

export function applyIdempotentObjectDelete(
  doc: VectorDocument,
  objectId: string
): VectorDocument {
  if (!objectId || !(objectId in doc.objects)) return doc;
  const nextObjects = { ...doc.objects };
  delete nextObjects[objectId];
  return { ...doc, objects: nextObjects };
}

export interface CollabClientHandlers {
  onStatus: (status: 'connecting' | 'connected' | 'disconnected' | 'error', detail?: string) => void;
  onPeersChange: (peers: CollabPeer[]) => void;
  onRemoteDoc: (doc: VectorDocument) => void;
  onRemoteUpsert: (obj: VectorObject) => void;
  onRemoteDelete: (objectId: string) => void;
}

/**
 * Real WebSocket client for VECTOR MASTER live collaboration rooms (/api/collab).
 * Supports room isolation, presence, throttled cursor updates, auto-reconnect,
 * and idempotent delta synchronization.
 */
export class CollabRoomClient {
  private ws: WebSocket | null = null;
  private closedByUser = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private lastCursorEmit = 0;
  private peers = new Map<string, CollabPeer>();
  public readonly peerId: string;
  public readonly peerColor: string;

  constructor(
    public readonly roomId: string,
    public readonly peerName: string,
    private readonly handlers: CollabClientHandlers
  ) {
    this.peerId = `peer_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    this.peerColor = pickPeerColor(this.peerId);
  }

  public connect(): void {
    if (typeof WebSocket === 'undefined') {
      this.handlers.onStatus('error', 'WebSocket unavailable in this environment');
      return;
    }
    this.closedByUser = false;
    this.handlers.onStatus('connecting');
    try {
      const ws = new WebSocket(buildCollabWsUrl(this.roomId));
      this.ws = ws;
      ws.onopen = () => {
        this.attempt = 0;
        this.handlers.onStatus('connected');
        this.send({
          type: 'join',
          roomId: this.roomId,
          peerId: this.peerId,
          name: this.peerName || 'Designer',
          color: this.peerColor,
        });
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(String(ev.data)) as CollabWireMessage;
          this.handleMessage(msg);
        } catch {
          // Ignore malformed wire message
        }
      };
      ws.onclose = () => {
        this.ws = null;
        if (this.closedByUser) {
          this.handlers.onStatus('disconnected');
          return;
        }
        this.handlers.onStatus('disconnected', 'Reconnecting...');
        const delay = Math.min(8000, 600 * Math.pow(1.6, this.attempt++));
        this.reconnectTimer = setTimeout(() => this.connect(), delay);
      };
      ws.onerror = () => {
        this.handlers.onStatus('error', 'Live room connection error');
      };
    } catch {
      this.handlers.onStatus('error', 'Failed to open collaboration socket');
    }
  }

  private handleMessage(msg: CollabWireMessage): void {
    switch (msg.type) {
      case 'welcome':
        this.peers.clear();
        for (const p of msg.peers) this.peers.set(p.id, p);
        this.handlers.onPeersChange(Array.from(this.peers.values()));
        if (msg.doc) this.handlers.onRemoteDoc(msg.doc);
        break;
      case 'peer:joined':
        this.peers.set(msg.peer.id, msg.peer);
        this.handlers.onPeersChange(Array.from(this.peers.values()));
        break;
      case 'peer:left':
        this.peers.delete(msg.peerId);
        this.handlers.onPeersChange(Array.from(this.peers.values()));
        break;
      case 'cursor:move': {
        const p = this.peers.get(msg.peerId);
        if (p) {
          this.peers.set(msg.peerId, { ...p, cursor: { x: msg.x, y: msg.y }, lastSeenAt: Date.now() });
          this.handlers.onPeersChange(Array.from(this.peers.values()));
        }
        break;
      }
      case 'obj:upsert':
        if (msg.peerId !== this.peerId) this.handlers.onRemoteUpsert(msg.object);
        break;
      case 'obj:delete':
        if (msg.peerId !== this.peerId) this.handlers.onRemoteDelete(msg.objectId);
        break;
      case 'doc:sync':
        if (msg.peerId !== this.peerId) this.handlers.onRemoteDoc(msg.doc);
        break;
      case 'error':
        this.handlers.onStatus('error', msg.message);
        break;
    }
  }

  private send(msg: CollabWireMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public syncDocument(doc: VectorDocument): void {
    this.send({ type: 'doc:sync', peerId: this.peerId, doc });
  }

  public broadcastCursor(x: number, y: number): void {
    const now = Date.now();
    if (now - this.lastCursorEmit < 60) return;
    this.lastCursorEmit = now;
    this.send({ type: 'cursor:move', peerId: this.peerId, x: Math.round(x), y: Math.round(y) });
  }

  public disconnect(): void {
    this.closedByUser = true;
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.peers.clear();
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.handlers.onPeersChange([]);
    this.handlers.onStatus('disconnected');
  }
}
