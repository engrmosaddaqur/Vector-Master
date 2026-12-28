import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CommandHistoryEngine, nextCommandId } from '../engine/commandEngine';
import {
  CrashRecoveryEngine,
  LocalStorageRecoveryStorage,
  PendingRecoveryCandidate,
} from '../engine/crashRecoveryEngine';
import {
  isGeometryWorkerAvailable,
  runBatchBoundsOffThread,
  runSimplifyOffThread,
} from '../engine/geometryWorkerBridge';
import { SpatialGridBucketIndex } from '../engine/spatialHitTest';
import { VectorDocument, VectorObject } from '../engine/types';
import {
  BUILT_IN_WORKSPACE_PRESETS,
  WorkspacePreset,
  hydrateWorkspacePreset,
  loadUserWorkspacePresets,
  resetBuiltInWorkspace,
  saveUserWorkspacePreset,
} from '../engine/workspacePresetEngine';

const APP_VERSION = '1.0.0';
const RECOVERY_SESSION_KEY = 'vm_live_engine_session_id';

function objectToCubicBounds(obj: VectorObject) {
  return {
    minX: obj.x,
    minY: obj.y,
    maxX: obj.x + Math.max(0, obj.width),
    maxY: obj.y + Math.max(0, obj.height),
  };
}

export interface StudioEnginesState {
  spatialIndexCount: number;
  workerAvailable: boolean;
  commandPastCount: number;
  commandDirty: boolean;
  pendingCrashCandidates: PendingRecoveryCandidate[];
  userWorkspacePresets: WorkspacePreset[];
  builtInWorkspacePresets: readonly WorkspacePreset[];
  querySpatialPoint: (x: number, y: number, tol?: number) => string[];
  querySpatialRect: (minX: number, minY: number, maxX: number, maxY: number) => string[];
  computeDocumentBoundsAsync: () => Promise<{ x: number; y: number; width: number; height: number } | null>;
  simplifyPointsAsync: (points: Array<{ x: number; y: number }>, tolerance?: number) => Promise<{ points: Array<{ x: number; y: number }>; usedWorker: boolean }>;
  restoreEngineRecovery: (sessionId: string) => VectorDocument | null;
  discardEngineRecovery: (sessionId: string) => void;
  saveEngineWorkspacePreset: (preset: Omit<WorkspacePreset, 'builtIn' | 'presetVersion'>) => WorkspacePreset;
  hydratePresetSafe: (raw: unknown) => WorkspacePreset;
  resetPresetToDefault: (presetId: string) => WorkspacePreset;
  markEngineSaved: () => void;
}

/**
 * Unified hook wiring the previously standalone background engines into the live editor:
 * - SpatialGridBucketIndex (incremental AABB spatial index synced to doc.objects)
 * - CommandHistoryEngine (coalescing / dirty-state telemetry mirror)
 * - CrashRecoveryEngine (debounced NDJSON journaling + atomic snapshot hygiene)
 * - geometryWorkerBridge (off-thread polyline simplify & batch bounds)
 * - workspacePresetEngine (safe preset hydration & custom preset storage)
 */
export function useStudioEngines(
  doc: VectorDocument,
  historyIndex: number,
  lastHistoryLabel?: string
): StudioEnginesState {
  const spatialRef = useRef<SpatialGridBucketIndex | null>(null);
  if (!spatialRef.current) {
    spatialRef.current = new SpatialGridBucketIndex(256);
  }

  const prevObjectsRef = useRef<Record<string, VectorObject>>({});
  const commandEngineRef = useRef<CommandHistoryEngine<VectorDocument> | null>(null);
  if (!commandEngineRef.current) {
    commandEngineRef.current = new CommandHistoryEngine<VectorDocument>({
      maxEntries: 150,
      coalesceWindowMs: 300,
    });
  }

  const recoveryEngineRef = useRef<CrashRecoveryEngine | null>(null);
  if (!recoveryEngineRef.current) {
    recoveryEngineRef.current = new CrashRecoveryEngine(new LocalStorageRecoveryStorage(), {
      recoveryRoot: 'vm_engine_sessions/',
      debounceMs: 1800,
      intervalSec: 90,
      maxAgeDays: 7,
      maxTotalBytes: 4_000_000,
    });
  }

  const sessionIdRef = useRef<string>('');
  const lastHistoryIndexRef = useRef<number>(historyIndex);
  const lastDocRef = useRef<VectorDocument>(doc);

  const [spatialIndexCount, setSpatialIndexCount] = useState(0);
  const [commandPastCount, setCommandPastCount] = useState(0);
  const [commandDirty, setCommandDirty] = useState(false);
  const [pendingCrashCandidates, setPendingCrashCandidates] = useState<PendingRecoveryCandidate[]>([]);
  const [userWorkspacePresets, setUserWorkspacePresets] = useState<WorkspacePreset[]>(() =>
    loadUserWorkspacePresets()
  );

  // One-time startup recovery detection + hygiene + session initialization
  useEffect(() => {
    const recovery = recoveryEngineRef.current!;
    const existingCandidates = recovery.detectPendingRecoveries(APP_VERSION);
    if (existingCandidates.length > 0) {
      setPendingCrashCandidates(existingCandidates);
    }
    recovery.runStorageHygiene();

    let sid = '';
    try {
      sid = sessionStorage.getItem(RECOVERY_SESSION_KEY) ?? '';
    } catch {
      sid = '';
    }
    if (!sid) {
      sid = `ses_${Date.now().toString(36)}`;
      try {
        sessionStorage.setItem(RECOVERY_SESSION_KEY, sid);
      } catch {
        // ignore sessionStorage restrictions
      }
    }
    sessionIdRef.current = sid;
    try {
      recovery.startSession(
        {
          sessionId: sid,
          docId: doc.id,
          title: doc.name || 'Untitled',
          appVersion: APP_VERSION,
          schemaVersion: '1.0.0',
        },
        JSON.stringify(doc)
      );
    } catch {
      // ignore quota errors in constrained webviews
    }

    const handleBeforeUnload = () => {
      try {
        recovery.cleanExit(sid, true);
      } catch {
        // ignore
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Incrementally sync SpatialGridBucketIndex whenever doc.objects changes
  useEffect(() => {
    const spatial = spatialRef.current!;
    const prev = prevObjectsRef.current;
    const next = doc.objects;

    const patches: Array<{ nodeId: string; bounds: ReturnType<typeof objectToCubicBounds> | null }> = [];
    for (const id of Object.keys(prev)) {
      if (!next[id]) {
        patches.push({ nodeId: id, bounds: null });
      }
    }
    for (const [id, obj] of Object.entries(next)) {
      const old = prev[id];
      if (!old || old !== obj) {
        patches.push({ nodeId: id, bounds: objectToCubicBounds(obj) });
      }
    }
    if (patches.length > 0) {
      spatial.patchNodes(patches);
      setSpatialIndexCount(spatial.getNodeCount());
    }
    prevObjectsRef.current = next;
  }, [doc.objects]);

  // Mirror committed history steps into CommandHistoryEngine + debounced CrashRecoveryEngine journal
  useEffect(() => {
    const prevIdx = lastHistoryIndexRef.current;
    if (historyIndex === prevIdx) {
      lastDocRef.current = doc;
      return;
    }

    const cmdEngine = commandEngineRef.current!;
    const prevDoc = lastDocRef.current;
    const label = lastHistoryLabel || 'Document Edit';

    if (historyIndex > prevIdx) {
      const cmdId = nextCommandId('edit');
      const capturedNext = doc;
      const capturedPrev = prevDoc;
      cmdEngine.execute(
        {
          id: cmdId,
          type: 'doc.commit',
          label,
          timestamp: Date.now(),
          affectedIds: Object.keys(doc.objects).slice(0, 12),
          do: () => capturedNext,
          undo: () => capturedPrev,
        },
        prevDoc
      );

      if (sessionIdRef.current) {
        try {
          recoveryEngineRef.current!.recordCommittedCommand(sessionIdRef.current, cmdId, label, {
            objectCount: Object.keys(doc.objects).length,
          });
          recoveryEngineRef.current!.flushIfDue(sessionIdRef.current, () => JSON.stringify(doc));
        } catch {
          // ignore quota errors
        }
      }
    } else if (historyIndex < prevIdx) {
      cmdEngine.undo(prevDoc);
    }

    lastHistoryIndexRef.current = historyIndex;
    lastDocRef.current = doc;
    setCommandPastCount(cmdEngine.getPastCount());
    setCommandDirty(cmdEngine.isDirty());
  }, [doc, historyIndex, lastHistoryLabel]);

  const querySpatialPoint = useCallback((x: number, y: number, tol = 4): string[] => {
    return spatialRef.current?.queryPoint({ x, y }, tol) ?? [];
  }, []);

  const querySpatialRect = useCallback((minX: number, minY: number, maxX: number, maxY: number): string[] => {
    return spatialRef.current?.queryRect({ minX, minY, maxX, maxY }) ?? [];
  }, []);

  const computeDocumentBoundsAsync = useCallback(async () => {
    const items = Object.values(doc.objects).map((o) => ({
      x: o.x,
      y: o.y,
      width: o.width,
      height: o.height,
    }));
    return runBatchBoundsOffThread(items);
  }, [doc.objects]);

  const simplifyPointsAsync = useCallback(
    async (points: Array<{ x: number; y: number }>, tolerance = 1.5) => {
      return runSimplifyOffThread(points, tolerance);
    },
    []
  );

  const restoreEngineRecovery = useCallback((sessionId: string): VectorDocument | null => {
    try {
      const res = recoveryEngineRef.current!.restoreSession(sessionId);
      const parsed = JSON.parse(res.snapshotJson) as VectorDocument;
      recoveryEngineRef.current!.discardRecovery(sessionId);
      setPendingCrashCandidates((prev) => prev.filter((c) => c.meta.sessionId !== sessionId));
      return parsed;
    } catch {
      return null;
    }
  }, []);

  const discardEngineRecovery = useCallback((sessionId: string) => {
    recoveryEngineRef.current!.discardRecovery(sessionId);
    setPendingCrashCandidates((prev) => prev.filter((c) => c.meta.sessionId !== sessionId));
  }, []);

  const saveEngineWorkspacePreset = useCallback(
    (preset: Omit<WorkspacePreset, 'builtIn' | 'presetVersion'>): WorkspacePreset => {
      const saved = saveUserWorkspacePreset({
        ...preset,
        builtIn: false,
        presetVersion: '1.0.0',
      });
      setUserWorkspacePresets(loadUserWorkspacePresets());
      return saved;
    },
    []
  );

  const hydratePresetSafe = useCallback((raw: unknown): WorkspacePreset => {
    return hydrateWorkspacePreset(raw).preset;
  }, []);

  const resetPresetToDefault = useCallback((presetId: string): WorkspacePreset => {
    return resetBuiltInWorkspace(presetId);
  }, []);

  const markEngineSaved = useCallback(() => {
    commandEngineRef.current?.markSaved();
    setCommandDirty(false);
  }, []);

  return useMemo(
    () => ({
      spatialIndexCount,
      workerAvailable: isGeometryWorkerAvailable(),
      commandPastCount,
      commandDirty,
      pendingCrashCandidates,
      userWorkspacePresets,
      builtInWorkspacePresets: BUILT_IN_WORKSPACE_PRESETS,
      querySpatialPoint,
      querySpatialRect,
      computeDocumentBoundsAsync,
      simplifyPointsAsync,
      restoreEngineRecovery,
      discardEngineRecovery,
      saveEngineWorkspacePreset,
      hydratePresetSafe,
      resetPresetToDefault,
      markEngineSaved,
    }),
    [
      spatialIndexCount,
      commandPastCount,
      commandDirty,
      pendingCrashCandidates,
      userWorkspacePresets,
      querySpatialPoint,
      querySpatialRect,
      computeDocumentBoundsAsync,
      simplifyPointsAsync,
      restoreEngineRecovery,
      discardEngineRecovery,
      saveEngineWorkspacePreset,
      hydratePresetSafe,
      resetPresetToDefault,
      markEngineSaved,
    ]
  );
}
