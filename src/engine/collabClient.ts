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
  | { type: 'request:sync' }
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
 * offline delta queueing, and idempotent delta synchronization.
 */
export class CollabRoomClient {
  private ws: WebSocket | null = null;
  private closedByUser = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private attempt = 0;
  private hasJoinedOnce = false;
  private lastCursorEmit = 0;
  private peers = new Map<string, CollabPeer>();
  private pendingDeltas: Array<
    | { type: 'obj:upsert'; peerId: string; object: VectorObject }
    | { type: 'obj:delete'; peerId: string; objectId: string }
  > = [];
  private static readonly MAX_PENDING_DELTAS = 200;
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
      case 'welcome': {
        this.peers.clear();
        for (const p of msg.peers) this.peers.set(p.id, p);
        this.handlers.onPeersChange(Array.from(this.peers.values()));
        if (msg.doc) this.handlers.onRemoteDoc(msg.doc);
        if (this.hasJoinedOnce && !msg.doc) {
          this.requestSync();
        }
        this.hasJoinedOnce = true;
        this.flushPendingDeltas();
        break;
      }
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

  private send(msg: CollabWireMessage): boolean {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
      return true;
    }
    return false;
  }

  private queueDelta(
    msg:
      | { type: 'obj:upsert'; peerId: string; object: VectorObject }
      | { type: 'obj:delete'; peerId: string; objectId: string }
  ): void {
    if (this.pendingDeltas.length >= CollabRoomClient.MAX_PENDING_DELTAS) {
      this.pendingDeltas.shift();
    }
    this.pendingDeltas.push(msg);
  }

  private flushPendingDeltas(): void {
    if (this.pendingDeltas.length === 0) return;
    const batch = this.pendingDeltas.splice(0);
    for (const msg of batch) {
      if (!this.send(msg)) {
        this.queueDelta(msg);
        break;
      }
    }
  }

  public getPendingDeltaCount(): number {
    return this.pendingDeltas.length;
  }

  public requestSync(): void {
    this.send({ type: 'request:sync' });
  }

  public upsertObject(object: VectorObject): void {
    const msg = { type: 'obj:upsert' as const, peerId: this.peerId, object };
    if (!this.send(msg) && !this.closedByUser) {
      this.queueDelta(msg);
    }
  }

  public deleteObject(objectId: string): void {
    const msg = { type: 'obj:delete' as const, peerId: this.peerId, objectId };
    if (!this.send(msg) && !this.closedByUser) {
      this.queueDelta(msg);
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

export function formatRoomInviteCode(roomId: string): string {
  return roomId.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
}

export function parseRoomInviteCode(input: string): string {
  const cleaned = input.trim();
  try {
    if (cleaned.includes('room=')) {
      const url = new URL(cleaned.startsWith('http') ? cleaned : `https://local/?${cleaned.replace(/^\?/, '')}`);
      const r = url.searchParams.get('room');
      if (r) return r.toLowerCase();
    }
  } catch {
    // fallback to plain room code
  }
  return cleaned.toLowerCase().replace(/[^a-z0-9-]/g, '');
}

/**
 * Tracks object ownership timestamps so collaborative undo prioritizes the local
 * peer's own edits and avoids reverting another designer's active work.
 */
export function createUndoOwnerGuard(localPeerId: string) {
  const remoteTouched = new Map<string, { peerId: string; at: number }>();
  return {
    markRemoteEdit(objectId: string, peerId: string, at = Date.now()) {
      if (peerId !== localPeerId) {
        remoteTouched.set(objectId, { peerId, at });
      }
    },
    isRecentlyEditedByRemote(objectId: string, windowMs = 8000, now = Date.now()): boolean {
      const entry = remoteTouched.get(objectId);
      return Boolean(entry && now - entry.at <= windowMs);
    },
    filterSafeUndoIds(candidateIds: string[], now = Date.now()): string[] {
      return candidateIds.filter((id) => !this.isRecentlyEditedByRemote(id, 8000, now));
    },
  };
}

