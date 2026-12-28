import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Link2, Mail, Phone, QrCode, Wifi, X } from 'lucide-react';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { ToolOptions } from '../app/useVectorEditor';
import {
  buildQrPayload,
  generateQrPreviewSvgData,
  generateVectorQrObjects,
  QrErrorCorrectionLevel,
  QrModuleStyle,
  QrPayloadKind,
} from '../engine/qrEngine';
import { Artboard, VectorObject } from '../engine/types';

interface QrGeneratorModalProps {
  isOpen: boolean;
  onClose: () => void;
  activeArtboard: Artboard;
  activeLayerId: string;
  targetPosition?: { x: number; y: number } | null;
  toolOptions: ToolOptions;
  onUpdateToolOptions: React.Dispatch<React.SetStateAction<ToolOptions>>;
  onInsertQrObjects: (objects: VectorObject[], label: string) => void;
}

export const QrGeneratorModal: React.FC<QrGeneratorModalProps> = ({
  isOpen,
  onClose,
  activeArtboard,
  activeLayerId,
  targetPosition,
  toolOptions,
  onUpdateToolOptions,
  onInsertQrObjects,
}) => {
  const [payloadKind, setPayloadKind] = useState<QrPayloadKind>('url');
  const [textInput, setTextInput] = useState(toolOptions.qrText || 'https://vectormaster.studio');
  const [wifiSsid, setWifiSsid] = useState('StudioGuest');
  const [wifiPassword, setWifiPassword] = useState('');
  const [wifiSecurity, setWifiSecurity] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [emailAddr, setEmailAddr] = useState('hello@vectormaster.studio');
  const [emailSubject, setEmailSubject] = useState('');
  const [phoneNum, setPhoneNum] = useState('+1 555 0140');

  const [ecc, setEcc] = useState<QrErrorCorrectionLevel>(toolOptions.qrEcc ?? 'M');
  const [style, setStyle] = useState<QrModuleStyle>(toolOptions.qrStyle ?? 'square');
  const [marginModules, setMarginModules] = useState<number>(toolOptions.qrMargin ?? 2);
  const [fgColor, setFgColor] = useState<string>(toolOptions.qrFgColor || '#0F172A');
  const [bgColor, setBgColor] = useState<string>(toolOptions.qrBgColor || '#FFFFFF');
  const [transparentBg, setTransparentBg] = useState<boolean>(Boolean(toolOptions.qrTransparentBg));
  const [qrSize, setQrSize] = useState<number>(toolOptions.qrSize ?? 220);
  const dialogRef = useRef<HTMLDivElement>(null);
  useFocusTrap(dialogRef, isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setTextInput(toolOptions.qrText || 'https://vectormaster.studio');
    setEcc(toolOptions.qrEcc ?? 'M');
    setStyle(toolOptions.qrStyle ?? 'square');
    setMarginModules(toolOptions.qrMargin ?? 2);
    setFgColor(toolOptions.qrFgColor || '#0F172A');
    setBgColor(toolOptions.qrBgColor || '#FFFFFF');
    setTransparentBg(Boolean(toolOptions.qrTransparentBg));
    setQrSize(toolOptions.qrSize ?? 220);
  }, [
    isOpen,
    toolOptions.qrText,
    toolOptions.qrEcc,
    toolOptions.qrStyle,
    toolOptions.qrMargin,
    toolOptions.qrFgColor,
    toolOptions.qrBgColor,
    toolOptions.qrTransparentBg,
    toolOptions.qrSize,
  ]);

  const resolvedPayload = useMemo(
    () =>
      buildQrPayload(payloadKind, {
        text: textInput,
        wifiSsid,
        wifiPassword,
        wifiSecurity,
        email: emailAddr,
        subject: emailSubject,
        phone: phoneNum,
      }),
    [payloadKind, textInput, wifiSsid, wifiPassword, wifiSecurity, emailAddr, emailSubject, phoneNum]
  );

  const preview = useMemo(() => {
    try {
      return {
        ok: true as const,
        data: generateQrPreviewSvgData({
          text: resolvedPayload,
          errorCorrectionLevel: ecc,
          moduleStyle: style,
          marginModules,
          size: 200,
        }),
      };
    } catch (err) {
      return {
        ok: false as const,
        error: err instanceof Error ? err.message : 'Payload exceeds QR capacity for current error correction level.',
      };
    }
  }, [resolvedPayload, ecc, style, marginModules]);

  if (!isOpen) return null;

  const handlePlaceQr = () => {
    if (!preview.ok) return;
    const clampedSize = Math.max(64, Math.min(2000, Math.round(qrSize || 220)));
    const placeX =
      targetPosition && Number.isFinite(targetPosition.x)
        ? Math.round(targetPosition.x)
        : Math.round(activeArtboard.x + (activeArtboard.width - clampedSize) / 2);
    const placeY =
      targetPosition && Number.isFinite(targetPosition.y)
        ? Math.round(targetPosition.y)
        : Math.round(activeArtboard.y + (activeArtboard.height - clampedSize) / 2);

    const res = generateVectorQrObjects({
      text: resolvedPayload,
      errorCorrectionLevel: ecc,
      moduleStyle: style,
      marginModules,
      fgColor,
      bgColor,
      transparentBg,
      x: placeX,
      y: placeY,
      size: clampedSize,
      layerId: activeLayerId,
    });

    onUpdateToolOptions((prev) => ({
      ...prev,
      qrText: resolvedPayload,
      qrEcc: ecc,
      qrStyle: style,
      qrMargin: marginModules,
      qrFgColor: fgColor,
      qrBgColor: bgColor,
      qrTransparentBg: transparentBg,
      qrSize: clampedSize,
    }));

    onInsertQrObjects(res.objects, `Insert Vector QR (${res.moduleCount}×${res.moduleCount})`);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={onClose}
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-label="Vector QR Code Generator"
        className="w-full max-w-2xl rounded-2xl bg-[var(--vm-bg-panel)] border border-[var(--vm-border)] shadow-2xl overflow-hidden text-xs"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[var(--vm-border)] bg-[var(--vm-bg-app)]">
          <div className="flex items-center gap-2.5">
            <span className="w-7 h-7 rounded-lg bg-sky-500/15 border border-sky-500/40 text-sky-400 flex items-center justify-center">
              <QrCode className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-display text-sm font-bold text-[var(--vm-text-primary)]">
                Vector QR Code Studio
              </h3>
              <p className="text-[11px] text-[var(--vm-text-muted)]">
                Generates editable, crisp compound SVG vector paths on the active artboard
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR Generator"
            className="p-1.5 rounded-lg text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)] hover:bg-[var(--vm-bg-elevated)]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Body */}
        <div className="grid grid-cols-1 md:grid-cols-[1fr_230px] gap-5 p-5">
          {/* Left Configuration Column */}
          <div className="space-y-3.5">
            {/* Payload Kind Tabs */}
            <div className="grid grid-cols-4 gap-1 p-1 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
              {(
                [
                  { id: 'url', label: 'URL / Text', icon: <Link2 className="w-3.5 h-3.5" /> },
                  { id: 'wifi', label: 'Wi-Fi', icon: <Wifi className="w-3.5 h-3.5" /> },
                  { id: 'email', label: 'Email', icon: <Mail className="w-3.5 h-3.5" /> },
                  { id: 'phone', label: 'Phone', icon: <Phone className="w-3.5 h-3.5" /> },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setPayloadKind(tab.id)}
                  className={`flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-md text-[11px] font-medium transition-colors ${
                    payloadKind === tab.id
                      ? 'bg-sky-500/20 text-sky-300 border border-sky-500/40'
                      : 'text-[var(--vm-text-muted)] hover:text-[var(--vm-text-primary)]'
                  }`}
                >
                  {tab.icon}
                  <span>{tab.label}</span>
                </button>
              ))}
            </div>

            {/* Payload Inputs */}
            {payloadKind === 'url' && (
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Destination URL or Plain Text</span>
                <textarea
                  rows={2}
                  value={textInput}
                  onChange={(e) => setTextInput(e.target.value)}
                  placeholder="https://example.com"
                  className="w-full px-3 py-2 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)] text-[var(--vm-text-primary)] font-mono-tabular focus:outline-none focus:border-sky-500"
                />
              </label>
            )}

            {payloadKind === 'wifi' && (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1 col-span-2 sm:col-span-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Network Name (SSID)</span>
                  <input
                    type="text"
                    value={wifiSsid}
                    onChange={(e) => setWifiSsid(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]"
                  />
                </label>
                <label className="space-y-1 col-span-2 sm:col-span-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Security</span>
                  <select
                    value={wifiSecurity}
                    onChange={(e) => setWifiSecurity(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]"
                  >
                    <option value="WPA">WPA / WPA2</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">Open (No Password)</option>
                  </select>
                </label>
                {wifiSecurity !== 'nopass' && (
                  <label className="space-y-1 col-span-2">
                    <span className="text-[11px] text-[var(--vm-text-muted)]">Password</span>
                    <input
                      type="text"
                      value={wifiPassword}
                      onChange={(e) => setWifiPassword(e.target.value)}
                      placeholder="Enter Wi-Fi passphrase"
                      className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]"
                    />
                  </label>
                )}
              </div>
            )}

            {payloadKind === 'email' && (
              <div className="grid grid-cols-2 gap-2.5">
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Email Address</span>
                  <input
                    type="email"
                    value={emailAddr}
                    onChange={(e) => setEmailAddr(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-[var(--vm-text-muted)]">Subject (optional)</span>
                  <input
                    type="text"
                    value={emailSubject}
                    onChange={(e) => setEmailSubject(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]"
                  />
                </label>
              </div>
            )}

            {payloadKind === 'phone' && (
              <label className="block space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Telephone Number</span>
                <input
                  type="tel"
                  value={phoneNum}
                  onChange={(e) => setPhoneNum(e.target.value)}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            )}

            {/* Styling & Precision Grid */}
            <div className="grid grid-cols-2 gap-3 pt-1">
              <div className="space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Vector Module Style</span>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      { id: 'square', label: 'Square' },
                      { id: 'rounded', label: 'Rounded' },
                      { id: 'dots', label: 'Dots' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setStyle(m.id)}
                      className={`py-1.5 px-2 rounded-md border text-[11px] transition-colors ${
                        style === m.id
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 font-medium'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)] hover:border-sky-500/40'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Error Correction</span>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'L', title: 'Low (7%)' },
                      { id: 'M', title: 'Medium (15%)' },
                      { id: 'Q', title: 'Quartile (25%)' },
                      { id: 'H', title: 'High (30%)' },
                    ] as const
                  ).map((lvl) => (
                    <button
                      key={lvl.id}
                      type="button"
                      title={lvl.title}
                      onClick={() => setEcc(lvl.id)}
                      className={`py-1.5 rounded-md border text-[11px] font-mono-tabular transition-colors ${
                        ecc === lvl.id
                          ? 'bg-sky-500/20 border-sky-500/50 text-sky-300 font-semibold'
                          : 'bg-[var(--vm-bg-app)] border-[var(--vm-border)] text-[var(--vm-text-secondary)]'
                      }`}
                    >
                      {lvl.id}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <div className="flex items-center justify-between text-[11px] text-[var(--vm-text-muted)]">
                  <span>Quiet Zone</span>
                  <span className="font-mono-tabular text-[var(--vm-text-primary)]">{marginModules} mod</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={6}
                  step={1}
                  value={marginModules}
                  onChange={(e) => setMarginModules(Number(e.target.value))}
                  className="w-full accent-sky-500"
                />
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Canvas Size (px)</span>
                <input
                  type="number"
                  min={64}
                  max={1600}
                  value={qrSize}
                  onChange={(e) => setQrSize(Math.max(64, Math.min(1600, Number(e.target.value) || 220)))}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)] font-mono-tabular"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center pt-0.5">
              <label className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
                <span className="text-[11px] text-[var(--vm-text-muted)]">Foreground</span>
                <div className="flex items-center gap-1.5">
                  <span className="font-mono-tabular text-[11px] uppercase">{fgColor}</span>
                  <input
                    type="color"
                    value={fgColor}
                    onChange={(e) => setFgColor(e.target.value)}
                    className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                  />
                </div>
              </label>

              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-[var(--vm-bg-app)] border border-[var(--vm-border)]">
                <label className="flex items-center gap-1.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={transparentBg}
                    onChange={(e) => setTransparentBg(e.target.checked)}
                    className="rounded accent-sky-500"
                  />
                  <span className="text-[11px] text-[var(--vm-text-muted)]">No BG</span>
                </label>
                {!transparentBg && (
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono-tabular text-[11px] uppercase">{bgColor}</span>
                    <input
                      type="color"
                      value={bgColor}
                      onChange={(e) => setBgColor(e.target.value)}
                      className="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0"
                    />
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right Live SVG Preview Column */}
          <div className="flex flex-col items-center justify-between rounded-xl border border-[var(--vm-border)] bg-[var(--vm-bg-app)] p-4">
            <div className="w-full flex items-center justify-between text-[10px] text-[var(--vm-text-muted)] mb-2">
              <span className="uppercase tracking-wider font-semibold">Live SVG Preview</span>
              {preview.ok && (
                <span className="font-mono-tabular text-sky-400">
                  V{preview.data.version} · {preview.data.moduleCount}×{preview.data.moduleCount}
                </span>
              )}
            </div>

            <div
              className="w-44 h-44 rounded-xl border border-[var(--vm-border)] flex items-center justify-center overflow-hidden shadow-inner"
              style={
                transparentBg
                  ? {
                      backgroundImage:
                        'linear-gradient(45deg, rgba(148,163,184,0.16) 25%, transparent 25%), linear-gradient(-45deg, rgba(148,163,184,0.16) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, rgba(148,163,184,0.16) 75%), linear-gradient(-45deg, transparent 75%, rgba(148,163,184,0.16) 75%)',
                      backgroundSize: '14px 14px',
                      backgroundPosition: '0 0, 0 7px, 7px -7px, -7px 0px',
                    }
                  : { backgroundColor: bgColor }
              }
            >
              {preview.ok ? (
                <svg viewBox="0 0 200 200" className="w-full h-full">
                  <path d={preview.data.d} fill={fgColor} fillRule="evenodd" />
                </svg>
              ) : (
                <p className="p-3 text-center text-[11px] text-rose-400">{preview.error}</p>
              )}
            </div>

            <div className="w-full mt-3 pt-2.5 border-t border-[var(--vm-border-subtle)] text-[10px] text-[var(--vm-text-muted)] font-mono-tabular flex items-center justify-between">
              <span>ECC: {ecc}</span>
              <span>Style: {style}</span>
              <span>{qrSize}px</span>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3 border-t border-[var(--vm-border)] bg-[var(--vm-bg-app)]">
          <span className="text-[11px] text-[var(--vm-text-muted)] truncate max-w-[360px] font-mono-tabular">
            Payload: {resolvedPayload}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 rounded-lg border border-[var(--vm-border)] hover:bg-[var(--vm-bg-elevated)] text-[var(--vm-text-secondary)]"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!preview.ok}
              onClick={handlePlaceQr}
              className="px-3.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-medium flex items-center gap-1.5 disabled:opacity-40"
            >
              <Check className="w-3.5 h-3.5" />
              <span>Place Vector QR</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
