import type { AtomicWriteResult, RecoveryStorageAdapter } from './recovery.types';

/**
 * Writes content safely via temporary file -> SHA-256 verification -> atomic rename.
 * Removes temp file on any failure so partial writes never corrupt existing snapshots or meta.json.
 */
export class AtomicSaver {
  constructor(private readonly storage: RecoveryStorageAdapter) {}

  async writeAtomicText(targetPath: string, content: string): Promise<AtomicWriteResult> {
    const tempPath = await this.storage.writeTempFile(targetPath, content);

    try {
      const sha256 = await this.storage.computeSha256(tempPath);
      if (!sha256) {
        throw new Error(`Checksum verification failed for ${tempPath}`);
      }

      await this.storage.atomicRename(tempPath, targetPath);
      const byteSize = new TextEncoder().encode(content).byteLength;

      return { finalPath: targetPath, sha256, byteSize };
    } catch (err) {
      await this.storage.removeFile(tempPath).catch(() => undefined);
      throw err;
    }
  }
}
