import React from 'react';
import { AlertTriangle, Palette, Users } from 'lucide-react';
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
}

/**
 * Compact floating/inline indicators for live Soft-Proofing, per-object CMYK Gamut Warnings,
 * and live Collaboration status.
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
}) => {
  const showCollab = collabStatus === 'connecting' || collabStatus === 'connected' || collabStatus === 'error';
  if (!softProofEnabled && !gamutOverlayEnabled && !showCollab) return null;

  return (
    <div className="pointer-events-auto flex items-center gap-1.5">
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
