import { computeIntegrityHashHex } from '../engine/vmPackage';
import type { RecoveryStorageAdapter } from './recovery.types';

async function sha256Hex(text: string): Promise<string> {
  if (typeof globalThis.crypto !== 'undefined' && globalThis.crypto.subtle) {
    const data = new TextEncoder().encode(text);
    const digest = await globalThis.crypto.subtle.digest('SHA-256', data);
    return Array.from(new Uint8Array(digest))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  }
  return computeIntegrityHashHex(text);
}

function bytesToString(data: Uint8Array | string): string {
  return typeof data === 'string' ? data : new TextDecoder().decode(data);
}

/**
 * In-memory implementation of RecoveryStorageAdapter (ideal for CI tests & fallback).
 */
export class InMemoryRecoveryStorageAdapter implements RecoveryStorageAdapter {
  public readonly files = new Map<string, string>();
  public readonly dirs = new Set<string>();
  public tempCounter = 0;

  constructor(private readonly sessionsRootDir: string) {}

  async ensureDir(dirPath: string): Promise<void> {
    this.dirs.add(dirPath);
  }

  async writeTempFile(targetPath: string, data: Uint8Array | string): Promise<string> {
    this.tempCounter += 1;
    const tempPath = `${targetPath}.${this.tempCounter}.tmp`;
    this.files.set(tempPath, bytesToString(data));
    return tempPath;
  }

  async computeSha256(fileOrBytesPath: string): Promise<string> {
    const content = this.files.get(fileOrBytesPath);
    if (content === undefined) return '';
    return sha256Hex(content);
  }

  async atomicRename(tempPath: string, targetPath: string): Promise<void> {
    const content = this.files.get(tempPath);
    if (content === undefined) throw new Error(`Temp file missing: ${tempPath}`);
    this.files.set(targetPath, content);
    this.files.delete(tempPath);
  }

  async appendLine(filePath: string, line: string): Promise<void> {
    const prev = this.files.get(filePath) ?? '';
    this.files.set(filePath, prev + line + '\n');
  }

  async readText(filePath: string): Promise<string | null> {
    return this.files.get(filePath) ?? null;
  }

  async exists(filePath: string): Promise<boolean> {
    return this.files.has(filePath);
  }

  async removeFile(filePath: string): Promise<void> {
    this.files.delete(filePath);
  }

  async removeDirRecursive(dirPath: string): Promise<void> {
    const prefix = dirPath.endsWith('/') ? dirPath : `${dirPath}/`;
    for (const k of Array.from(this.files.keys())) {
      if (k === dirPath || k.startsWith(prefix)) this.files.delete(k);
    }
    this.dirs.delete(dirPath);
  }

  async listSessions(): Promise<string[]> {
    const prefix = this.sessionsRootDir.endsWith('/')
      ? this.sessionsRootDir
      : `${this.sessionsRootDir}/`;
    const ids = new Set<string>();
    for (const k of this.files.keys()) {
      if (!k.startsWith(prefix)) continue;
      const rest = k.slice(prefix.length);
      const slash = rest.indexOf('/');
      if (slash > 0) ids.add(rest.slice(0, slash));
    }
    return Array.from(ids);
  }
}

/**
 * Browser / WebView localStorage-backed RecoveryStorageAdapter.
 * Implements the exact same interface as Windows Electron FS & Android private filesDir adapters.
 */
export class WebLocalStorageRecoveryAdapter implements RecoveryStorageAdapter {
  private readonly ns = 'vm_recovery::';
  private tempCounter = 0;

  constructor(private readonly sessionsRootDir: string) {}

  private key(p: string): string {
    return `${this.ns}${p}`;
  }

  async ensureDir(_dirPath: string): Promise<void> {
    // flat key-value store requires no directory creation
  }

  async writeTempFile(targetPath: string, data: Uint8Array | string): Promise<string> {
    this.tempCounter += 1;
    const tempPath = `${targetPath}.${this.tempCounter}.tmp`;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(this.key(tempPath), bytesToString(data));
    }
    return tempPath;
  }

  async computeSha256(fileOrBytesPath: string): Promise<string> {
    if (typeof localStorage === 'undefined') return '';
    const content = localStorage.getItem(this.key(fileOrBytesPath));
    if (content === null) return '';
    return sha256Hex(content);
  }

  async atomicRename(tempPath: string, targetPath: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    const content = localStorage.getItem(this.key(tempPath));
    if (content === null) throw new Error(`Temp file missing: ${tempPath}`);
    localStorage.setItem(this.key(targetPath), content);
    localStorage.removeItem(this.key(tempPath));
  }

  async appendLine(filePath: string, line: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    const k = this.key(filePath);
    const prev = localStorage.getItem(k) ?? '';
    localStorage.setItem(k, prev + line + '\n');
  }

  async readText(filePath: string): Promise<string | null> {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(this.key(filePath));
  }

  async exists(filePath: string): Promise<boolean> {
    if (typeof localStorage === 'undefined') return false;
    return localStorage.getItem(this.key(filePath)) !== null;
  }

  async removeFile(filePath: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    localStorage.removeItem(this.key(filePath));
  }

  async removeDirRecursive(dirPath: string): Promise<void> {
    if (typeof localStorage === 'undefined') return;
    const prefix = this.key(dirPath.endsWith('/') ? dirPath : `${dirPath}/`);
    const toRemove: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && k.startsWith(prefix)) toRemove.push(k);
    }
    for (const k of toRemove) localStorage.removeItem(k);
  }

  async listSessions(): Promise<string[]> {
    if (typeof localStorage === 'undefined') return [];
    const prefix = this.key(
      this.sessionsRootDir.endsWith('/') ? this.sessionsRootDir : `${this.sessionsRootDir}/`
    );
    const ids = new Set<string>();
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(prefix)) continue;
      const rest = k.slice(prefix.length);
      const slash = rest.indexOf('/');
      if (slash > 0) ids.add(rest.slice(0, slash));
    }
    return Array.from(ids);
  }
}

export interface ElectronRecoveryBridge {
  ensureDir(dirPath: string): Promise<void>;
  writeTempFile(targetPath: string, content: string, isBase64: boolean): Promise<string>;
  computeSha256(filePath: string): Promise<string>;
  atomicRename(tempPath: string, targetPath: string): Promise<void>;
  appendLine(filePath: string, line: string): Promise<void>;
  readText(filePath: string): Promise<string | null>;
  exists(filePath: string): Promise<boolean>;
  removeFile(filePath: string): Promise<void>;
  removeDirRecursive(dirPath: string): Promise<void>;
  listSessions(): Promise<string[]>;
}

export interface AndroidRecoveryBridge {
  recoveryEnsureDir(dirPath: string): boolean;
  recoveryWriteTemp(targetPath: string, content: string, isBase64: boolean): string;
  recoverySha256(filePath: string): string;
  recoveryAtomicRename(tempPath: string, targetPath: string): boolean;
  recoveryAppendLine(filePath: string, line: string): boolean;
  recoveryReadText(filePath: string): string | null;
  recoveryExists(filePath: string): boolean;
  recoveryRemoveFile(filePath: string): boolean;
  recoveryRemoveDir(dirPath: string): boolean;
  recoveryListSessions(): string;
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return typeof btoa === 'function' ? btoa(binary) : Buffer.from(bytes).toString('base64');
}

function assertNoTraversal(p: string): void {
  const norm = p.replace(/\\/g, '/');
  if (norm.split('/').some((seg) => seg === '..')) {
    throw new Error(`Invalid recovery path (traversal rejected): ${p}`);
  }
}

/**
 * Windows (.exe) Electron IPC RecoveryStorageAdapter backed by userData/recovery/sessions.
 */
export class ElectronRecoveryStorageAdapter implements RecoveryStorageAdapter {
  constructor(private readonly bridge: ElectronRecoveryBridge) {}

  async ensureDir(dirPath: string): Promise<void> {
    assertNoTraversal(dirPath);
    await this.bridge.ensureDir(dirPath);
  }

  async writeTempFile(targetPath: string, data: Uint8Array | string): Promise<string> {
    assertNoTraversal(targetPath);
    if (typeof data === 'string') {
      return this.bridge.writeTempFile(targetPath, data, false);
    }
    return this.bridge.writeTempFile(targetPath, uint8ToBase64(data), true);
  }

  async computeSha256(fileOrBytesPath: string): Promise<string> {
    assertNoTraversal(fileOrBytesPath);
    return this.bridge.computeSha256(fileOrBytesPath);
  }

  async atomicRename(tempPath: string, targetPath: string): Promise<void> {
    assertNoTraversal(targetPath);
    await this.bridge.atomicRename(tempPath, targetPath);
  }

  async appendLine(filePath: string, line: string): Promise<void> {
    assertNoTraversal(filePath);
    await this.bridge.appendLine(filePath, line);
  }

  async readText(filePath: string): Promise<string | null> {
    assertNoTraversal(filePath);
    return this.bridge.readText(filePath);
  }

  async exists(filePath: string): Promise<boolean> {
    assertNoTraversal(filePath);
    return this.bridge.exists(filePath);
  }

  async removeFile(filePath: string): Promise<void> {
    assertNoTraversal(filePath);
    await this.bridge.removeFile(filePath);
  }

  async removeDirRecursive(dirPath: string): Promise<void> {
    assertNoTraversal(dirPath);
    await this.bridge.removeDirRecursive(dirPath);
  }

  async listSessions(): Promise<string[]> {
    return this.bridge.listSessions();
  }
}

/**
 * Android (.apk) native JavascriptInterface RecoveryStorageAdapter backed by private filesDir.
 */
export class AndroidRecoveryStorageAdapter implements RecoveryStorageAdapter {
  constructor(private readonly bridge: AndroidRecoveryBridge) {}

  async ensureDir(dirPath: string): Promise<void> {
    assertNoTraversal(dirPath);
    if (!this.bridge.recoveryEnsureDir(dirPath)) {
      throw new Error(`Android ensureDir failed for ${dirPath}`);
    }
  }

  async writeTempFile(targetPath: string, data: Uint8Array | string): Promise<string> {
    assertNoTraversal(targetPath);
    const tempPath =
      typeof data === 'string'
        ? this.bridge.recoveryWriteTemp(targetPath, data, false)
        : this.bridge.recoveryWriteTemp(targetPath, uint8ToBase64(data), true);
    if (!tempPath) {
      throw new Error(`Android temp write failed for ${targetPath}`);
    }
    return tempPath;
  }

  async computeSha256(fileOrBytesPath: string): Promise<string> {
    assertNoTraversal(fileOrBytesPath);
    return this.bridge.recoverySha256(fileOrBytesPath);
  }

  async atomicRename(tempPath: string, targetPath: string): Promise<void> {
    assertNoTraversal(targetPath);
    if (!this.bridge.recoveryAtomicRename(tempPath, targetPath)) {
      throw new Error(`Android atomic rename failed for ${targetPath}`);
    }
  }

  async appendLine(filePath: string, line: string): Promise<void> {
    assertNoTraversal(filePath);
    if (!this.bridge.recoveryAppendLine(filePath, line)) {
      throw new Error(`Android appendLine failed for ${filePath}`);
    }
  }

  async readText(filePath: string): Promise<string | null> {
    assertNoTraversal(filePath);
    return this.bridge.recoveryReadText(filePath);
  }

  async exists(filePath: string): Promise<boolean> {
    assertNoTraversal(filePath);
    return this.bridge.recoveryExists(filePath);
  }

  async removeFile(filePath: string): Promise<void> {
    assertNoTraversal(filePath);
    this.bridge.recoveryRemoveFile(filePath);
  }

  async removeDirRecursive(dirPath: string): Promise<void> {
    assertNoTraversal(dirPath);
    this.bridge.recoveryRemoveDir(dirPath);
  }

  async listSessions(): Promise<string[]> {
    try {
      const parsed = JSON.parse(this.bridge.recoveryListSessions());
      return Array.isArray(parsed) ? parsed.filter((s): s is string => typeof s === 'string') : [];
    } catch {
      return [];
    }
  }
}

/**
 * Selects the best available RecoveryStorageAdapter at runtime:
 * Electron FS (Windows .exe) -> Android filesDir (.apk) -> Web localStorage -> InMemory fallback.
 */
export function createPlatformRecoveryStorageAdapter(sessionsRootDir: string): {
  adapter: RecoveryStorageAdapter;
  platform: 'windows' | 'android' | 'web';
} {
  const win = typeof window !== 'undefined' ? (window as unknown as Record<string, unknown>) : undefined;
  const electronRecovery = (win?.electronAPI as { recovery?: ElectronRecoveryBridge } | undefined)?.recovery;
  if (electronRecovery && typeof electronRecovery.atomicRename === 'function') {
    return { adapter: new ElectronRecoveryStorageAdapter(electronRecovery), platform: 'windows' };
  }
  const androidBridge = win?.VectorMasterAndroid as Partial<AndroidRecoveryBridge> | undefined;
  if (androidBridge && typeof androidBridge.recoveryAtomicRename === 'function') {
    return {
      adapter: new AndroidRecoveryStorageAdapter(androidBridge as AndroidRecoveryBridge),
      platform: 'android',
    };
  }
  if (typeof localStorage !== 'undefined') {
    return { adapter: new WebLocalStorageRecoveryAdapter(sessionsRootDir), platform: 'web' };
  }
  return { adapter: new InMemoryRecoveryStorageAdapter(sessionsRootDir), platform: 'web' };
}

