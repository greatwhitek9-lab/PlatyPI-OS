import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  HardDrive,
  ShieldCheck,
  Smartphone,
  X,
  AlertTriangle,
} from 'lucide-react';
import {
  CURATED_OFFLINE_PROFILES,
  OPTIONAL_OFFLINE_PACKS,
  VAULT_MODEL_CATALOG,
  calculateStoragePlan,
  type CuratedProfileId,
  type InstallModeId,
} from '../utils/modelVaultLogic';
import type { PermissionPolicy } from '../utils/securityPermissionsLogic';
import { downloadFromEndpoint } from '../utils/browserDownload';

interface FirstBootWizardModalProps {
  open: boolean;
  initialMode: InstallModeId;
  initialProfile: CuratedProfileId;
  permissionPolicy: PermissionPolicy;
  onClose: () => void;
  onComplete: (config: {
    installMode: InstallModeId;
    profileId: CuratedProfileId;
    driveCapacityGb: number;
    selectedModelIds: string[];
    selectedPackIds: string[];
    permissionPolicy: PermissionPolicy;
  }) => void;
}

const INSTALL_MODES: Array<{
  id: InstallModeId;
  title: string;
  subtitle: string;
  detail: string;
  defaultDriveGb: number;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  {
    id: 'raspberry-pi',
    title: 'Raspberry Pi 5 — microSD / USB SSD',
    subtitle: 'Flagship ARM64 OS · Built-in Wi-Fi Hotspot & USB-C Gadget',
    detail:
      'Dedicated Pi 5 field appliance with 5"/7" Pi Touch 2 support, radio udev rules, local Edge 4B AI, and browser access from any phone or laptop.',
    defaultDriveGb: 32,
    icon: Cpu,
  },
  {
    id: 'permanent-host',
    title: 'Raspberry Pi 5 — PCIe NVMe HAT+',
    subtitle: 'PCIe Gen 3 NVMe SSD · 8 GB / 16 GB RAM Pro Rig',
    detail:
      'High-speed NVMe Pi 5 build for rapid capture storage, dual Edge 4B + Coder 7B local models, and continuous SDR/Mesh telemetry.',
    defaultDriveGb: 128,
    icon: HardDrive,
  },
  {
    id: 'portable-usb',
    title: 'Android Phone Companion (PlatyPi.apk)',
    subtitle: 'Signed Offline Android APK · Pairs with Pi 5 Hotspot / USB-C',
    detail:
      'Maintained native Android app that runs 100% offline in your pocket or connects directly to your Raspberry Pi 5 over Wi-Fi or USB-C.',
    defaultDriveGb: 16,
    icon: Smartphone,
  },
];

export const FirstBootWizardModal: React.FC<FirstBootWizardModalProps> = ({
  open,
  initialMode,
  initialProfile,
  permissionPolicy,
  onClose,
  onComplete,
}) => {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [installMode, setInstallMode] = useState<InstallModeId>(initialMode);
  const [profileId, setProfileId] = useState<CuratedProfileId>(initialProfile);
  const [driveCapacityGb, setDriveCapacityGb] = useState<number>(
    initialMode === 'permanent-host' ? 128 : 32
  );

  const initialProfObj =
    CURATED_OFFLINE_PROFILES.find((p) => p.id === initialProfile) || CURATED_OFFLINE_PROFILES[1];
  const [selectedModelIds, setSelectedModelIds] = useState<string[]>(initialProfObj.modelIds);
  const [selectedPackIds, setSelectedPackIds] = useState<string[]>(initialProfObj.packIds);
  const [draftPolicy, setDraftPolicy] = useState<PermissionPolicy>(permissionPolicy);

  const storagePlan = useMemo(
    () =>
      calculateStoragePlan({
        installMode,
        driveCapacityGb,
        selectedModelIds,
        selectedPackIds,
      }),
    [installMode, driveCapacityGb, selectedModelIds, selectedPackIds]
  );

  if (!open) return null;

  const applyProfile = (id: CuratedProfileId) => {
    setProfileId(id);
    const prof = CURATED_OFFLINE_PROFILES.find((p) => p.id === id);
    if (prof) {
      setSelectedModelIds([...prof.modelIds]);
      setSelectedPackIds([...prof.packIds]);
      if (driveCapacityGb < prof.recommendedDriveGb) {
        setDriveCapacityGb(prof.recommendedDriveGb);
      }
    }
  };

  const toggleModel = (id: string) => {
    setSelectedModelIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const togglePack = (id: string) => {
    setSelectedPackIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFinish = () => {
    onComplete({
      installMode,
      profileId,
      driveCapacityGb,
      selectedModelIds,
      selectedPackIds,
      permissionPolicy: draftPolicy,
    });
  };

  const vaultScriptHref = `/api/models/vault/script?models=${encodeURIComponent(
    selectedModelIds.join(',')
  )}`;

  const usedPct = Math.min(
    100,
    Math.round((storagePlan.totalRequiredGb / Math.max(1, driveCapacityGb)) * 100)
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="first-boot-wizard-title"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-wider text-emerald-400">
              PlatyPi OS 1.1 · First-Boot Offline Setup · Step {step} of 3
            </p>
            <h2 id="first-boot-wizard-title" className="mt-0.5 text-lg font-semibold text-white">
              {step === 1
                ? 'Choose Your Deployment Mode'
                : step === 2
                  ? 'Select Offline Profile & Plan Storage'
                  : 'Confirm Security & Permission Defaults'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close setup wizard"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-3 border-b border-slate-800 bg-slate-950/60 text-xs font-mono">
          {[
            { num: 1 as const, label: '1 · Target (Pi 5 / NVMe / APK)' },
            { num: 2 as const, label: '2 · Profile & Storage' },
            { num: 3 as const, label: '3 · Permissions & Vault' },
          ].map((tab) => (
            <button
              key={tab.num}
              type="button"
              onClick={() => setStep(tab.num)}
              className={`border-b-2 px-3 py-2.5 text-left transition-colors ${
                step === tab.num
                  ? 'border-emerald-400 text-emerald-300 bg-slate-900/80'
                  : 'border-transparent text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {step === 1 && (
            <div className="space-y-3">
              <p className="text-sm text-slate-300">
                Tell PlatyPi how you plan to run this machine so storage limits, touch density, and
                offline model recommendations fit your hardware from day one.
              </p>
              <div className="grid gap-3 sm:grid-cols-3">
                {INSTALL_MODES.map((mode) => {
                  const Icon = mode.icon;
                  const active = installMode === mode.id;
                  return (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => {
                        setInstallMode(mode.id);
                        setDriveCapacityGb(mode.defaultDriveGb);
                      }}
                      className={`flex flex-col rounded-xl border p-4 text-left transition-colors ${
                        active
                          ? 'border-emerald-400 bg-emerald-500/10 text-white'
                          : 'border-slate-800 bg-slate-950/60 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      <Icon
                        className={`h-5 w-5 ${active ? 'text-emerald-400' : 'text-slate-400'}`}
                      />
                      <div className="mt-3 text-sm font-semibold">{mode.title}</div>
                      <div className="mt-1 font-mono text-[11px] text-slate-400">
                        {mode.subtitle}
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-300">{mode.detail}</p>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              {/* Curated Profiles */}
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <span className="font-mono text-xs uppercase tracking-wider text-slate-400">
                    Curated Offline Profiles
                  </span>
                  <span className="font-mono text-xs text-slate-400">
                    Pick a preset — no model math required
                  </span>
                </div>
                <div className="grid gap-2.5 sm:grid-cols-2">
                  {CURATED_OFFLINE_PROFILES.map((prof) => {
                    const active = profileId === prof.id;
                    return (
                      <button
                        key={prof.id}
                        type="button"
                        onClick={() => applyProfile(prof.id)}
                        className={`rounded-xl border p-3.5 text-left transition-colors ${
                          active
                            ? 'border-emerald-400 bg-emerald-500/10'
                            : 'border-slate-800 bg-slate-950/60 hover:border-slate-700'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-white">{prof.name}</span>
                          <span className="font-mono text-[11px] tabular-nums text-emerald-300">
                            {prof.recommendedDriveGb} GB+ · {prof.minRamGb} GB RAM
                          </span>
                        </div>
                        <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                          {prof.audience}
                        </div>
                        <p className="mt-1.5 text-xs text-slate-300">{prof.summary}</p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Storage Planner */}
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <HardDrive className="h-4 w-4 text-cyan-400" />
                    <span className="text-sm font-semibold text-white">Pre-Install Storage Planner</span>
                  </div>
                  <div className="flex items-center gap-2 text-xs">
                    <span className="text-slate-400">Target Drive Size:</span>
                    {[16, 32, 64, 128, 256].map((gb) => (
                      <button
                        key={gb}
                        type="button"
                        onClick={() => setDriveCapacityGb(gb)}
                        className={`rounded px-2 py-1 font-mono tabular-nums ${
                          driveCapacityGb === gb
                            ? 'bg-cyan-500 text-slate-950 font-semibold'
                            : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                        }`}
                      >
                        {gb} GB
                      </button>
                    ))}
                  </div>
                </div>

                {/* Progress Bar */}
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all ${
                      !storagePlan.fitsOnDrive
                        ? 'bg-rose-500'
                        : storagePlan.lowStorageWarning
                          ? 'bg-amber-400'
                          : 'bg-emerald-400'
                    }`}
                    style={{ width: `${usedPct}%` }}
                  />
                </div>

                <div className="mt-2.5 grid grid-cols-2 gap-2 font-mono text-xs tabular-nums sm:grid-cols-5">
                  <div>
                    <div className="text-slate-400">OS Base</div>
                    <div className="text-white">{storagePlan.osBaseGb.toFixed(2)} GB</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Models ({selectedModelIds.length})</div>
                    <div className="text-cyan-300">{storagePlan.modelsGb.toFixed(2)} GB</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Packs ({selectedPackIds.length})</div>
                    <div className="text-slate-200">{storagePlan.optionalPacksGb.toFixed(2)} GB</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Staging Headroom</div>
                    <div className="text-slate-200">{storagePlan.safetyHeadroomGb.toFixed(2)} GB</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Free After Install</div>
                    <div
                      className={
                        !storagePlan.fitsOnDrive
                          ? 'text-rose-400 font-semibold'
                          : storagePlan.lowStorageWarning
                            ? 'text-amber-300 font-semibold'
                            : 'text-emerald-400 font-semibold'
                      }
                    >
                      {storagePlan.projectedFreeGb.toFixed(2)} GB
                    </div>
                  </div>
                </div>

                {(!storagePlan.fitsOnDrive || storagePlan.lowStorageWarning) && (
                  <div className="mt-3 flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                    <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-400" />
                    <span>{storagePlan.recommendation}</span>
                  </div>
                )}

                {/* Fine-tune Models & Packs */}
                <div className="mt-3 grid gap-3 border-t border-slate-800 pt-3 sm:grid-cols-2">
                  <div>
                    <div className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                      Included Local Models
                    </div>
                    <div className="space-y-1.5">
                      {VAULT_MODEL_CATALOG.map((m) => {
                        const checked = selectedModelIds.includes(m.id);
                        return (
                          <label
                            key={m.id}
                            className="flex cursor-pointer items-center justify-between gap-2 rounded border border-slate-800/80 bg-slate-900/80 px-2.5 py-1.5 text-xs hover:border-slate-700"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleModel(m.id)}
                                className="accent-emerald-400"
                              />
                              <span className="truncate text-slate-200">{m.name}</span>
                            </span>
                            <span className="shrink-0 font-mono tabular-nums text-slate-400">
                              {m.sizeGb.toFixed(2)} GB
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <div className="mb-1.5 font-mono text-[11px] uppercase tracking-wider text-slate-400">
                      Optional Offline Packs
                    </div>
                    <div className="space-y-1.5">
                      {OPTIONAL_OFFLINE_PACKS.map((pk) => {
                        const checked = selectedPackIds.includes(pk.id);
                        return (
                          <label
                            key={pk.id}
                            className="flex cursor-pointer items-center justify-between gap-2 rounded border border-slate-800/80 bg-slate-900/80 px-2.5 py-1.5 text-xs hover:border-slate-700"
                          >
                            <span className="flex items-center gap-2 truncate">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => togglePack(pk.id)}
                                className="accent-emerald-400"
                              />
                              <span className="truncate text-slate-200">{pk.label}</span>
                            </span>
                            <span className="shrink-0 font-mono tabular-nums text-slate-400">
                              {pk.sizeGb.toFixed(2)} GB
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span className="text-sm font-semibold text-white">
                    Permission-Aware Defaults
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  PlatyPi separates read-only inspection from system or network actions. You can
                  change any permission anytime inside Control Center → Security &amp; Permissions.
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ['networkAccess', 'Network Access (OSINT / OpenSky)'],
                      ['deviceAccess', 'Device & Radio Access (Wi-Fi / BLE / SDR)'],
                      ['locationAccess', 'Location & GPS Fix'],
                      ['filesystemWrites', 'Filesystem Writes (Captures / Vault)'],
                      ['scriptExecution', 'Script Execution (Local AI Wake/Sync)'],
                      ['externalToolLaunches', 'External Tool Launches (Wireshark / tshark)'],
                    ] as const
                  ).map(([key, label]) => (
                    <label
                      key={key}
                      className="flex cursor-pointer items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs text-slate-200"
                    >
                      <span>{label}</span>
                      <input
                        type="checkbox"
                        checked={draftPolicy[key]}
                        onChange={(e) =>
                          setDraftPolicy((prev) => ({ ...prev, [key]: e.target.checked }))
                        }
                        className="accent-emerald-400"
                      />
                    </label>
                  ))}
                </div>
                <label className="mt-2.5 flex cursor-pointer items-center justify-between rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-xs text-emerald-200">
                  <span>Require explicit confirmation before system or external-network actions</span>
                  <input
                    type="checkbox"
                    checked={draftPolicy.requireConfirmForMutations}
                    onChange={(e) =>
                      setDraftPolicy((prev) => ({
                        ...prev,
                        requireConfirmForMutations: e.target.checked,
                      }))
                    }
                    className="accent-emerald-400"
                  />
                </label>
              </div>

              <div className="rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-sm font-semibold text-white">
                      Ready to Sync Selected Models Offline
                    </div>
                    <p className="mt-0.5 text-xs text-slate-400">
                      Download the unified cross-platform <code className="text-cyan-300">platypi-vault.sh</code>{' '}
                      script configured for your {selectedModelIds.length} selected model(s) (resume +
                      SHA-256 verification + import from another drive).
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void downloadFromEndpoint(vaultScriptHref, 'platypi-vault.sh')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-200 hover:bg-cyan-500/25"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Download platypi-vault.sh
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-slate-800 bg-slate-950/60 px-5 py-3.5">
          <button
            type="button"
            onClick={() => (step > 1 ? setStep((s) => (s - 1) as 1 | 2 | 3) : onClose())}
            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700"
          >
            {step > 1 ? 'Back' : 'Skip for Now'}
          </button>
          <div className="flex items-center gap-2">
            {step < 3 ? (
              <button
                type="button"
                onClick={() => setStep((s) => (s + 1) as 1 | 2 | 3)}
                className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                Continue
              </button>
            ) : (
              <button
                type="button"
                onClick={handleFinish}
                className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
              >
                <CheckCircle2 className="h-4 w-4" />
                Save Profile &amp; Launch OS 1.1
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
