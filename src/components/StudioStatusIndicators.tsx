import React from 'react';
import { AlertTriangle, Palette, ShieldCheck, Users } from 'lucide-react';
import { SOFT_PROOF_PROFILES, SoftProofProfile } from '../engine/softProofEngine';

export interface StudioStatusIndicatorsProps {
  softProofEnabled: boolean;
  softProofProfile: SoftProofProfile;
  gamutWarningCount: number;
  gamutOverlayEnabled: boolean;
  onToggleGamutOverlay: () => void;
  onOpenSoftProof: () => void;
  collabStatus: 'idle' | 'connecting' | 'connected' | 'disconnected' | 'error';
  collabPeerCount: number;
  onOpenCollab: () => void;
  healthScore?: number;
  onOpenHealth?: () => void;
}

/**
 * Compact floating/inline indicators for live Soft-Proofing, per-object CMYK Gamut Warnings,
 * Document Health score, and live Collaboration status.
 */
export const StudioStatusIndicators: React.FC<StudioStatusIndicatorsProps> = ({
  softProofEnabled,
  softProofProfile,
  gamutWarningCount,
  gamutOverlayEnabled,
  onToggleGamutOverlay,
  onOpenSoftProof,
  collabStatus,
  collabPeerCount,
  onOpenCollab,
  healthScore,
  onOpenHealth,
}) => {
  const showCollab = collabStatus === 'connecting' || collabStatus === 'connected' || collabStatus === 'error';
  const showHealth = Boolean(onOpenHealth && typeof healthScore === 'number');
  if (!softProofEnabled && !gamutOverlayEnabled && !showCollab && !showHealth) return null;

  const healthChipClass =
    (healthScore ?? 100) >= 90
      ? 'bg-neutral-900/85 text-emerald-300 border-emerald-500/40 hover:bg-neutral-800'
      : (healthScore ?? 100) >= 70
        ? 'bg-amber-500/95 text-black border-amber-300 hover:bg-amber-400'
        : 'bg-rose-600/95 text-white border-rose-300 hover:bg-rose-500';

  return (
    <div className="pointer-events-auto flex items-center gap-1.5">
      {showHealth && (
        <button
          type="button"
          onClick={onOpenHealth}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold shadow border ${healthChipClass}`}
          title="Open Document Health Inspector"
        >
          <ShieldCheck className="w-3 h-3" />
          <span>Health {healthScore}</span>
        </button>
      )}
      {softProofEnabled && (
        <button
          type="button"
          onClick={onOpenSoftProof}
          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-amber-500/95 hover:bg-amber-400 text-[10px] font-semibold text-black shadow"
          title="Open CMYK Soft-Proofing & Gamut Check"
        >
          <Palette className="w-3 h-3" />
          <span>Soft-Proof: {SOFT_PROOF_PROFILES[softProofProfile].label}</span>
        </button>
      )}
      {(softProofEnabled || gamutOverlayEnabled) && gamutWarningCount > 0 && (
        <button
          type="button"
          onClick={onToggleGamutOverlay}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold shadow border ${
            gamutOverlayEnabled
              ? 'bg-fuchsia-600 text-white border-fuchsia-300'
              : 'bg-neutral-900/90 text-fuchsia-300 border-fuchsia-500/50 hover:bg-neutral-800'
          }`}
          title="Toggle per-object CMYK out-of-gamut highlight overlay"
        >
          <AlertTriangle className="w-3 h-3" />
          <span>{gamutWarningCount} Out-of-Gamut</span>
        </button>
      )}
      {showCollab && (
        <button
          type="button"
          onClick={onOpenCollab}
          className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold shadow border ${
            collabStatus === 'connected'
              ? 'bg-emerald-600/90 text-white border-emerald-300/60'
              : collabStatus === 'error'
                ? 'bg-rose-600/90 text-white border-rose-300/60'
                : 'bg-sky-600/90 text-white border-sky-300/60'
          }`}
          title="Open Live Collaboration Room"
        >
          <Users className="w-3 h-3" />
          <span>
            {collabStatus === 'connected'
              ? `${collabPeerCount} Live`
              : collabStatus === 'connecting'
                ? 'Reconnecting…'
                : 'Collab Error'}
          </span>
        </button>
      )}
    </div>
  );
};
