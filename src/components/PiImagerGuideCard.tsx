import React, { useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  Check,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Terminal,
  Wrench,
} from 'lucide-react';
import {
  PI5_BOOTFS_BUNDLE_FILENAME,
  PI5_BUNDLED_FLASH_FILENAME,
  type Pi5OneShotConfig,
} from '../utils/pi5OneShotInstaller';
import {
  formatPi5DirectImageFilename,
  type Pi5OsBuildConfig,
} from '../utils/pi5ImageBuilderLogic';

export interface PiImagerGuideCardProps {
  config: Pi5OsBuildConfig;
  oneShotConfig: Pi5OneShotConfig;
  copiedId: string | null;
  onCopy: (id: string, text: string) => void;
  onDownloadBootfsBundle?: () => void;
  onDownloadImagerManifest?: () => void;
}

type GuideTabId = 'standard-bootfs' | 'custom-img' | 'troubleshooting';

export const PiImagerGuideCard: React.FC<PiImagerGuideCardProps> = ({
  config,
  oneShotConfig,
  copiedId,
  onCopy,
  onDownloadBootfsBundle,
  onDownloadImagerManifest,
}) => {
  const [activeTab, setActiveTab] = useState<GuideTabId>('standard-bootfs');

  const hostLabel = oneShotConfig.keepExistingHostname
    ? 'raspberrypi.local'
    : `${oneShotConfig.hostname}.local`;
  const directImageName = formatPi5DirectImageFilename(config);

  const winInjectCmd = 'powershell -ExecutionPolicy Bypass -File .\\inject-bootfs.ps1';
  const unixInjectCmd = 'bash ./inject-bootfs.sh';
  const customBuildCmd = `sudo bash ./${PI5_BUNDLED_FLASH_FILENAME}`;
  const repoLaunchCmd = 'rpi-imager --repo ./platypi-pi5-imager.json';

  return (
    <section
      data-testid="pi-imager-guide-card"
      className="bg-[#11161D] border border-[#1E293B] rounded-xl p-5 md:p-6 space-y-5"
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-mono text-[#5EEAD4]">
            <span>Official Method</span>
            <span aria-hidden="true">·</span>
            <span>Windows · macOS · Linux</span>
          </div>
          <h4 className="text-base md:text-lg font-bold text-[#F8FAFC] flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-[#14B8A6] shrink-0" />
            <span>Step-by-Step Guide: Flashing with Raspberry Pi Imager (Pi Flasher)</span>
          </h4>
          <p className="text-xs text-slate-300 leading-relaxed max-w-3xl">
            Flash your microSD card, USB 3.0 SSD, or M.2 NVMe drive reliably on a PC or Mac using
            the official Raspberry Pi Imager desktop utility—no in-app Android card flashing needed.
          </p>
        </div>

        <a
          href="https://www.raspberrypi.com/software/"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#14B8A6]/50 bg-[#0B2A27] hover:bg-[#0E3632] text-xs font-semibold text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0 self-start lg:self-auto"
        >
          <span>Get Raspberry Pi Imager</span>
          <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
        </a>
      </div>

      {/* Checklist Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-[#0B0F14] border border-[#1E293B] text-xs">
        <div>
          <div className="font-semibold text-[#F8FAFC]">1. Storage &amp; Reader</div>
          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
            32 GB+ microSD (A2/U3), USB 3.0 SSD, or NVMe M.2 adapter connected to your computer.
          </p>
        </div>
        <div>
          <div className="font-semibold text-[#F8FAFC]">2. Pi 5 Power Supply</div>
          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
            Use an official 27W USB-C PD (5V/5A) supply so NVMe drives and USB RF dongles never
            brown out.
          </p>
        </div>
        <div>
          <div className="font-semibold text-[#F8FAFC]">3. First-Boot Window</div>
          <p className="text-[11px] text-slate-400 mt-0.5 leading-relaxed">
            Allow 3–5 minutes on first power-on for rootfs expansion, Kali/Parrot APT pinning, and
            service start.
          </p>
        </div>
      </div>

      {/* Workflow Tabs */}
      <div
        role="tablist"
        aria-label="Raspberry Pi Imager flashing methods"
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-[#090D12] border border-[#1E293B]"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'standard-bootfs'}
          data-testid="pi-imager-tab-standard"
          onClick={() => setActiveTab('standard-bootfs')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'standard-bootfs'
              ? 'bg-[#14B8A6] text-[#042F2E]'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Method 1: Standard Pi OS + Bootfs (Win/Mac/Linux)</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'custom-img'}
          data-testid="pi-imager-tab-custom"
          onClick={() => setActiveTab('custom-img')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'custom-img'
              ? 'bg-[#14B8A6] text-[#042F2E]'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Method 2: Custom .img / --repo</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'troubleshooting'}
          data-testid="pi-imager-tab-troubleshoot"
          onClick={() => setActiveTab('troubleshooting')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
            activeTab === 'troubleshooting'
              ? 'bg-[#14B8A6] text-[#042F2E]'
              : 'text-slate-300 hover:text-white'
          }`}
        >
          <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Troubleshooting &amp; NVMe Boot</span>
        </button>
      </div>

      {/* TAB 1: STANDARD PI OS + BOOTFS BUNDLE */}
      {activeTab === 'standard-bootfs' && (
        <div className="space-y-3.5 text-xs" data-testid="pi-imager-panel-standard">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2">
              <div className="font-bold text-[#F8FAFC]">
                Step 1 · Select Device, OS &amp; Storage in Pi Imager
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                <li>
                  Open <strong className="text-white">Raspberry Pi Imager</strong> and plug your
                  microSD card or USB SSD/NVMe reader into your computer.
                </li>
                <li>
                  Click <strong className="text-white">Choose Device</strong> → select{' '}
                  <code className="font-mono text-[#5EEAD4]">Raspberry Pi 5</code> (or Pi 4).
                </li>
                <li>
                  Click <strong className="text-white">Choose OS</strong> → pick{' '}
                  <code className="font-mono text-[#5EEAD4]">Raspberry Pi OS (64-bit)</code> for
                  Touch Display 2 / HDMI desktop, or{' '}
                  <code className="font-mono text-slate-200">
                    Raspberry Pi OS (other) → Raspberry Pi OS Lite (64-bit)
                  </code>{' '}
                  for headless SSH.
                </li>
                <li>
                  Click <strong className="text-white">Choose Storage</strong> → carefully select
                  your target card/drive.
                </li>
              </ol>
            </div>

            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2">
              <div className="font-bold text-[#F8FAFC]">
                Step 2 · Configure OS Customisation Before Writing
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                <li>
                  Click <strong className="text-white">Next</strong> → choose{' '}
                  <strong className="text-[#5EEAD4]">Edit Settings</strong>.
                </li>
                <li>
                  <strong className="text-white">General tab:</strong> Set hostname (e.g.{' '}
                  <code className="font-mono text-[#5EEAD4]">{oneShotConfig.hostname}</code>),
                  username &amp; password, Wi-Fi SSID/password + country code, and locale/timezone.
                </li>
                <li>
                  <strong className="text-white">Services tab:</strong> Enable{' '}
                  <strong className="text-[#5EEAD4]">SSH</strong> (password authentication or your
                  SSH public key) so your phone/laptop can link automatically.
                </li>
                <li>
                  Click <strong className="text-white">Save</strong> →{' '}
                  <strong className="text-white">Yes</strong> to apply settings →{' '}
                  <strong className="text-white">Yes</strong> to erase and flash. Wait for both{' '}
                  <em>Writing</em> and <em>Verifying</em> to finish.
                </li>
              </ol>
            </div>

            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#F8FAFC]">
                  Step 3 · Re-Insert Drive &amp; Inject Bootfs Bundle
                </span>
                {onDownloadBootfsBundle && (
                  <button
                    type="button"
                    onClick={onDownloadBootfsBundle}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5EEAD4] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3 h-3" />
                    <span>Get Bootfs ZIP</span>
                  </button>
                )}
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                <li>
                  Pi Imager auto-ejects the card when done—unplug and re-plug the reader so your
                  PC mounts the small FAT32 <code className="font-mono text-[#5EEAD4]">bootfs</code>{' '}
                  partition (<code className="font-mono text-slate-200">E:\</code> or{' '}
                  <code className="font-mono text-slate-200">/Volumes/bootfs</code>).
                </li>
                <li>
                  If Windows pops up <em>&ldquo;You need to format the disk&rdquo;</em> for the
                  Linux partition, click <strong className="text-white">Cancel</strong>.
                </li>
                <li>
                  Unzip <code className="font-mono text-slate-200">{PI5_BOOTFS_BUNDLE_FILENAME}</code>{' '}
                  and run the injector (or use <strong className="text-white">Option B</strong>{' '}
                  above if running PlatyPi locally on that PC):
                </li>
              </ol>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2 bg-[#090D12] border border-[#1E293B] rounded-lg px-2.5 py-1.5">
                  <code className="font-mono text-[11px] text-slate-200 truncate">
                    Win: {winInjectCmd}
                  </code>
                  <button
                    type="button"
                    onClick={() => onCopy('guide-win-inject', winInjectCmd)}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5EEAD4] hover:text-white whitespace-nowrap shrink-0"
                  >
                    {copiedId === 'guide-win-inject' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === 'guide-win-inject' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                <div className="flex items-center justify-between gap-2 bg-[#090D12] border border-[#1E293B] rounded-lg px-2.5 py-1.5">
                  <code className="font-mono text-[11px] text-slate-200 truncate">
                    Mac/Linux: {unixInjectCmd}
                  </code>
                  <button
                    type="button"
                    onClick={() => onCopy('guide-unix-inject', unixInjectCmd)}
                    className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5EEAD4] hover:text-white whitespace-nowrap shrink-0"
                  >
                    {copiedId === 'guide-unix-inject' ? (
                      <Check className="w-3 h-3" />
                    ) : (
                      <Copy className="w-3 h-3" />
                    )}
                    <span>{copiedId === 'guide-unix-inject' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2">
              <div className="font-bold text-[#F8FAFC]">
                Step 4 · Eject, Boot Pi 5 &amp; Open Cockpit
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                <li>
                  Safely eject <code className="font-mono text-slate-200">bootfs</code>, insert the
                  card/drive into your Raspberry Pi 5, and connect power.
                </li>
                <li>
                  Wait <strong className="text-white">3–5 minutes</strong> on first boot (do not
                  unplug while the green ACT LED blinks steadily).{' '}
                  <code className="font-mono text-slate-200">platypi-firstrun.service</code> copies
                  files to <code className="font-mono text-slate-200">/opt/platypi</code> and
                  reboots once.
                </li>
                <li>
                  Open <code className="font-mono text-[#5EEAD4]">http://localhost:{oneShotConfig.appPort}</code>{' '}
                  on the Pi 5 screen, or{' '}
                  <code className="font-mono text-[#5EEAD4]">
                    http://{hostLabel}:{oneShotConfig.appPort}
                  </code>{' '}
                  from any browser or <code className="font-mono text-slate-200">PlatyPi.apk</code>{' '}
                  on the same Wi-Fi.
                </li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: CUSTOM .IMG / --REPO */}
      {activeTab === 'custom-img' && (
        <div className="space-y-3.5 text-xs" data-testid="pi-imager-panel-custom">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2.5">
              <div className="font-bold text-[#F8FAFC]">
                1. Build or Download a Custom .img.xz / .img.gz
              </div>
              <p className="text-slate-300 leading-relaxed">
                Use <strong className="text-white">Option A</strong> above on Linux/WSL2 Ubuntu to
                bake a complete Pi OS + PlatyPi OS + Kali/Parrot{' '}
                <code className="font-mono text-[#5EEAD4]">.img.xz</code>, or download{' '}
                <code className="font-mono text-slate-200">{directImageName}</code> from Advanced
                Tools.
              </p>
              <div className="flex items-center justify-between gap-2 bg-[#090D12] border border-[#1E293B] rounded-lg px-2.5 py-1.5">
                <code className="font-mono text-[11px] text-slate-200 truncate">
                  {customBuildCmd}
                </code>
                <button
                  type="button"
                  onClick={() => onCopy('guide-custom-bake', customBuildCmd)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5EEAD4] hover:text-white whitespace-nowrap shrink-0"
                >
                  {copiedId === 'guide-custom-bake' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedId === 'guide-custom-bake' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-400 leading-relaxed">
                Tip: Pass <code className="font-mono text-slate-300">--flash=/dev/sdX</code> if you
                want the Linux script to write directly, or flash the generated{' '}
                <code className="font-mono text-slate-300">.img.xz</code> inside Pi Imager on any
                Windows or macOS machine.
              </p>
            </div>

            <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#F8FAFC]">
                  2. Flash with Pi Imager &ldquo;Use custom&rdquo; or --repo
                </span>
                {onDownloadImagerManifest && (
                  <button
                    type="button"
                    onClick={onDownloadImagerManifest}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#5EEAD4] hover:text-white whitespace-nowrap shrink-0"
                  >
                    <Download className="w-3 h-3" />
                    <span>Get .json</span>
                  </button>
                )}
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-slate-300 leading-relaxed">
                <li>
                  In Raspberry Pi Imager: <strong className="text-white">Choose Device</strong> →{' '}
                  <code className="font-mono text-[#5EEAD4]">Raspberry Pi 5</code>.
                </li>
                <li>
                  Click <strong className="text-white">Choose OS</strong> → scroll to the bottom →{' '}
                  <strong className="text-[#5EEAD4]">Use custom</strong> and select your{' '}
                  <code className="font-mono text-slate-200">.img.xz</code> or{' '}
                  <code className="font-mono text-slate-200">.img.gz</code> file.
                </li>
                <li>
                  Pick <strong className="text-white">Choose Storage</strong> → click{' '}
                  <strong className="text-white">Next</strong>. When asked to apply OS
                  customisation, choose <strong className="text-white">No</strong> for pre-baked
                  images (or <strong className="text-white">Edit Settings</strong> only to add your
                  Wi-Fi).
                </li>
                <li>
                  Or launch Imager directly with the PlatyPi SHA-256 repository manifest:
                </li>
              </ol>
              <div className="flex items-center justify-between gap-2 bg-[#090D12] border border-[#1E293B] rounded-lg px-2.5 py-1.5">
                <code className="font-mono text-[11px] text-slate-200 truncate">
                  {repoLaunchCmd}
                </code>
                <button
                  type="button"
                  onClick={() => onCopy('guide-repo-launch', repoLaunchCmd)}
                  className="inline-flex items-center gap-1 text-[11px] font-mono text-[#5EEAD4] hover:text-white whitespace-nowrap shrink-0"
                >
                  {copiedId === 'guide-repo-launch' ? (
                    <Check className="w-3 h-3" />
                  ) : (
                    <Copy className="w-3 h-3" />
                  )}
                  <span>{copiedId === 'guide-repo-launch' ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: TROUBLESHOOTING & NVME BOOT */}
      {activeTab === 'troubleshooting' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-xs" data-testid="pi-imager-panel-troubleshoot">
          <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2">
            <div className="font-bold text-[#F8FAFC] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
              <span>Windows Asks to Format Disk / Missing bootfs</span>
            </div>
            <p className="text-slate-300 leading-relaxed">
              Always click <strong className="text-white">Cancel</strong> if Windows asks to format
              a partition after flashing. Linux uses an <code className="font-mono">ext4</code>{' '}
              rootfs that Windows cannot read; only the small FAT32{' '}
              <code className="font-mono text-[#5EEAD4]">bootfs</code> volume should mount. If{' '}
              <code className="font-mono">bootfs</code> doesn&apos;t show up right after verify,
              unplug the card reader for 3 seconds and plug it back in.
            </p>
          </div>

          <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2">
            <div className="font-bold text-[#F8FAFC]">
              Updating Pi 5 Bootloader for M.2 NVMe / USB SSD
            </div>
            <p className="text-slate-300 leading-relaxed">
              If a PCIe NVMe HAT+ won&apos;t boot on first try, flash a spare microSD card in Pi
              Imager via <strong className="text-white">Choose OS → Misc utility images → Bootloader (Pi 5 family) → NVMe/USB Boot</strong>.
              Boot the Pi 5 from that microSD until the screen turns solid green (or the green LED
              blinks rapidly), power off, remove the microSD, and boot from NVMe.
            </p>
          </div>

          <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2">
            <div className="font-bold text-[#F8FAFC]">
              Pi Imager &ldquo;Verification Failed&rdquo; Error
            </div>
            <p className="text-slate-300 leading-relaxed">
              Plug the card reader directly into a motherboard USB 3.0 port (avoid unpowered hubs),
              disable aggressive antivirus real-time scanning on removable drives temporarily, or
              test a known-good A2/U3 microSD card (counterfeit cards commonly fail Pi Imager&apos;s
              post-write hash check).
            </p>
          </div>

          <div className="bg-[#0B0F14] border border-[#1E293B] rounded-xl p-4 space-y-2">
            <div className="font-bold text-[#F8FAFC]">
              Checking First-Boot Status Over SSH or Monitor
            </div>
            <p className="text-slate-300 leading-relaxed">
              If <code className="font-mono text-[#5EEAD4]">http://{hostLabel}:{oneShotConfig.appPort}</code>{' '}
              is not reachable after 5 minutes, SSH into the Pi 5 (or open a terminal on HDMI) and
              inspect <code className="font-mono text-slate-200">journalctl -u platypi-firstrun -u platypi -n 80</code>{' '}
              to verify network and service startup.
            </p>
          </div>
        </div>
      )}
    </section>
  );
};
