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
