import React, { useMemo, useState } from 'react';
import {
  Activity,
  Bluetooth,
  Check,
  Copy,
  Cpu,
  Download,
  ExternalLink,
  FileCode2,
  ListFilter,
  Radio,
  Search,
  Terminal,
} from 'lucide-react';
import {
  BLE_CATEGORY_META,
  BLE_HARDWARE_VARIANTS,
  BLE_SNIFFER_UDEV_RULES,
  BLE_TOOL_CATALOG,
  BleCommandOptions,
  BleInstallOs,
  BleToolCategory,
  BleToolEntry,
  buildBleCommand,
  buildBleInstallScript,
  filterBleTools,
  getBleChannelPlan,
  parseBluezScanOutput,
} from '../utils/bleToolSuiteEngine';
import { downloadTextFile } from '../utils/browserDownload';
import {
  finishGotchiRun,
  formatPlainEnglishStep,
  logGotchiEvent,
  startGotchiRun,
} from '../utils/gotchiLiveFeedEngine';

type SuiteSubTab = 'catalog' | 'variants' | 'install' | 'parser' | 'channels';

interface BleToolSuitePanelProps {
  onOpenKaliCli?: (command?: string) => void;
  onJumpToUbertooth?: () => void;
  onJumpToHeltec?: () => void;
}

const CATEGORY_ORDER: Array<BleToolCategory | 'all'> = [
  'all',
  'kali-bluez',
  'ubertooth',
  'opensource-variants',
  'nrf-zephyr',
  'analysis-pcap',
  'security-audit',
];

export const BleToolSuitePanel: React.FC<BleToolSuitePanelProps> = ({
  onOpenKaliCli,
  onJumpToUbertooth,
  onJumpToHeltec,
}) => {
  const [subTab, setSubTab] = useState<SuiteSubTab>('catalog');
  const [category, setCategory] = useState<BleToolCategory | 'all'>('all');
  const [query, setQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [installOs, setInstallOs] = useState<BleInstallOs>('kali-debian');
  const [parserInput, setParserInput] = useState(
    `LE Scan ...\nAA:BB:CC:11:22:33 (unknown)\nAA:BB:CC:11:22:33 Lab Beacon\nDevice D8:3A:DD:10:44:9B PlatyPi Sensor Node`
  );
  const [cmdOpts, setCmdOpts] = useState<BleCommandOptions>({
    iface: 'hci0',
    advChannel: 37,
    targetMac: 'D8:3A:DD:10:44:9B',
    serialPort: '/dev/ttyACM0',
    pcapFile: 'ble_session.pcap',
  });

  const filteredTools = useMemo(() => filterBleTools(category, query), [category, query]);
  const channelPlan = useMemo(() => getBleChannelPlan(), []);
  const installScript = useMemo(() => buildBleInstallScript(installOs), [installOs]);
  const parsedDevices = useMemo(() => parseBluezScanOutput(parserInput), [parserInput]);

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { all: BLE_TOOL_CATALOG.length };
    for (const tool of BLE_TOOL_CATALOG) {
      counts[tool.category] = (counts[tool.category] ?? 0) + 1;
    }
    return counts;
  }, []);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1600);
    } catch {
      // Clipboard may be unavailable
    }
  };

  const handleRunInMonitor = (tool: BleToolEntry) => {
    const builtCmd = buildBleCommand(tool, cmdOpts);
    const runId = startGotchiRun({
      title: `${tool.name} (${BLE_CATEGORY_META[tool.category].shortLabel})`,
      mode: 'assisted',
      gotchiName: tool.gotchiLead,
      toolName: tool.name,
      command: builtCmd,
      plainEnglishStep: formatPlainEnglishStep(
        tool.gotchiLead,
        tool.name,
        'dispatched a defensive BLE command to the terminal',
        builtCmd
      ),
      input: {
        binary: tool.binary,
        package: tool.packageName,
        command: builtCmd,
        options: cmdOpts,
      },
      progressTotal: 2,
      autoOpen: true,
    });

    if (onOpenKaliCli) {
      logGotchiEvent(runId, {
        kind: 'step',
        toolName: 'Kali CLI Bridge',
        summary: `${tool.gotchiLead} handed "${builtCmd}" off to the Kali Terminal Lab.`,
        progressDone: 1,
      });
      onOpenKaliCli(builtCmd);
    }

    finishGotchiRun(runId, {
      status: 'completed',
      summary: `${tool.gotchiLead} prepared and dispatched ${tool.name} (${builtCmd}).`,
      output: {
        readyCommand: builtCmd,
        hardwareHint: tool.hardwareHint,
        requiresRoot: Boolean(tool.requiresRoot),
      },
    });
  };

  const handleLiveHostBleProbe = async () => {
    const runId = startGotchiRun({
      title: 'Live Host Bluetooth & Sniffer Probe',
      mode: 'multi-tool',
      gotchiName: 'Koalagotchi',
      toolName: 'Host BLE Controller',
      tools: ['BlueZ / Host BT', 'OSINT Tool Check'],
      command: 'GET /api/live/ble-scan & GET /api/osint/env',
      plainEnglishStep: formatPlainEnglishStep(
        'Koalagotchi',
        'Host BLE Controller',
        'checking host Bluetooth radio and installed BLE binaries'
      ),
      input: { endpoints: ['/api/live/ble-scan', '/api/osint/env'] },
      progressTotal: 2,
      autoOpen: true,
    });

    try {
      const [bleRes, envRes] = await Promise.all([
        fetch('/api/live/ble-scan').then((r) => r.json()).catch(() => null),
        fetch('/api/osint/env').then((r) => r.json()).catch(() => null),
      ]);
      logGotchiEvent(runId, {
        kind: 'output',
        toolName: 'Host BLE Controller',
        summary: 'Host Bluetooth scan endpoint responded.',
        payload: bleRes ?? { note: 'Unavailable' },
        progressDone: 1,
      });
      finishGotchiRun(runId, {
        status: bleRes?.detections?.length > 0 ? 'completed' : 'warning',
        summary:
          bleRes?.note ||
          `Koalagotchi checked host BLE radio (${bleRes?.detections?.length ?? 0} device(s)) and environment tools.`,
        output: { bleScan: bleRes, hostEnv: envRes },
      });
    } catch {
      finishGotchiRun(runId, {
        status: 'error',
        summary: 'Koalagotchi could not reach the host BLE probe endpoint.',
      });
    }
  };

  const handleParseToMonitor = () => {
    const runId = startGotchiRun({
      title: 'BlueZ Scan Output Parse',
      mode: 'full-auto',
      gotchiName: 'Koalagotchi',
      toolName: 'BlueZ Output Parser',
      command: 'parseBluezScanOutput(stdin)',
      plainEnglishStep: formatPlainEnglishStep(
        'Koalagotchi',
        'BlueZ Output Parser',
        'extracting deduplicated MAC addresses and names from pasted BlueZ output'
      ),
      input: parserInput,
      progressTotal: 1,
      autoOpen: true,
    });
    finishGotchiRun(runId, {
      status: parsedDevices.length > 0 ? 'completed' : 'warning',
      summary: `Koalagotchi extracted ${parsedDevices.length} unique Bluetooth device(s) from pasted CLI output.`,
      output: parsedDevices,
    });
  };

  return (
    <div
      data-testid="ble-tool-suite-panel"
      className="bg-[#0F151E] border border-[#24303D] rounded-xl overflow-hidden"
    >
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-[#222D3A] bg-gradient-to-r from-[#0C1924] via-[#101824] to-[#111920] flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono">
            <span className="text-[#5EEAD4] uppercase tracking-wider">
              Compiled BLE Suite · {BLE_TOOL_CATALOG.length} Tools
            </span>
            <span className="text-[#475569]">·</span>
            <span className="text-[#FDBA74]">{BLE_HARDWARE_VARIANTS.length} Hardware Variants</span>
          </div>
          <h2 className="text-xl font-display font-bold text-[#F8FAFC]">
            Complete Bluetooth LE, Kali BlueZ &amp; Open-Source Sniffer Toolkit
          </h2>
          <p className="text-xs text-[#9FB0C3] max-w-2xl">
            One unified workbench covering Kali Linux BlueZ CLI utilities, Great Scott Gadgets Ubertooth One, and open-source variants including Sniffle (TI CC2652), BtleJack (Micro:bit), whsniff (CC2540), Nordic nRF52840 Sniffer, HackRF ice9-bt, Mirage, and Wireshark/tshark.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            data-testid="ble-suite-probe-host"
            onClick={() => void handleLiveHostBleProbe()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#051412] transition-colors whitespace-nowrap"
          >
            <Activity className="w-3.5 h-3.5" aria-hidden="true" />
            Probe Live Host BT
          </button>
          <button
            type="button"
            onClick={() =>
              downloadTextFile(
                BLE_SNIFFER_UDEV_RULES,
                '99-platypi-ble-sniffers.rules',
                'text/plain;charset=utf-8'
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] transition-colors whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
            udev Rules
          </button>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center gap-1 px-4 py-2.5 bg-[#0B1017] border-b border-[#222D3A]">
        {(
          [
            ['catalog', 'Tool Catalog & Launcher', ListFilter],
            ['variants', 'Ubertooth vs Variants', Cpu],
            ['install', 'Install & udev Builder', FileCode2],
            ['parser', 'BlueZ Output Parser', Terminal],
            ['channels', 'BLE Channels (0–39)', Radio],
          ] as const
        ).map(([id, label, Icon]) => {
          const active = subTab === id;
          return (
            <button
              key={id}
              type="button"
              data-testid={`ble-suite-subtab-${id}`}
              onClick={() => setSubTab(id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                active
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-[#9FB0C3] hover:text-white hover:bg-[#161E28]'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Body */}
      <div className="p-5 sm:p-6 space-y-5">
        {subTab === 'catalog' && (
          <>
            {/* Interactive shared command parameters */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 p-3.5 rounded-lg bg-[#0A0F16] border border-[#222D3A]">
              <label className="space-y-1 text-[11px] font-mono text-[#9FB0C3]">
                <span>HCI Interface</span>
                <input
                  type="text"
                  value={cmdOpts.iface}
                  onChange={(e) => setCmdOpts((p) => ({ ...p, iface: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded bg-[#111822] border border-[#2B394A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-[#9FB0C3]">
                <span>Adv Channel</span>
                <select
                  value={cmdOpts.advChannel}
                  onChange={(e) =>
                    setCmdOpts((p) => ({
                      ...p,
                      advChannel: Number(e.target.value) as 37 | 38 | 39,
                    }))
                  }
                  className="w-full px-2.5 py-1.5 rounded bg-[#111822] border border-[#2B394A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                >
                  <option value={37}>Ch 37 (2402 MHz)</option>
                  <option value={38}>Ch 38 (2426 MHz)</option>
                  <option value={39}>Ch 39 (2480 MHz)</option>
                </select>
              </label>
              <label className="space-y-1 text-[11px] font-mono text-[#9FB0C3]">
                <span>Authorized Target MAC</span>
                <input
                  type="text"
                  value={cmdOpts.targetMac}
                  onChange={(e) => setCmdOpts((p) => ({ ...p, targetMac: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded bg-[#111822] border border-[#2B394A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-[#9FB0C3]">
                <span>Serial Port (Sniffle/nRF)</span>
                <input
                  type="text"
                  value={cmdOpts.serialPort}
                  onChange={(e) => setCmdOpts((p) => ({ ...p, serialPort: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded bg-[#111822] border border-[#2B394A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                />
              </label>
              <label className="space-y-1 text-[11px] font-mono text-[#9FB0C3]">
                <span>PCAP Output File</span>
                <input
                  type="text"
                  value={cmdOpts.pcapFile}
                  onChange={(e) => setCmdOpts((p) => ({ ...p, pcapFile: e.target.value }))}
                  className="w-full px-2.5 py-1.5 rounded bg-[#111822] border border-[#2B394A] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
                />
              </label>
            </div>

            {/* Category filter + search */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center gap-1.5">
                {CATEGORY_ORDER.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      data-testid={`ble-cat-${cat}`}
                      onClick={() => setCategory(cat)}
                      className={`inline-flex items-center px-2.5 py-1.5 rounded-md text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-[#14B8A6]/15 border-[#14B8A6]/70 text-[#5EEAD4]'
                          : 'bg-[#0B1017] border-[#24303D] text-[#9FB0C3] hover:text-white'
                      }`}
                    >
                      {BLE_CATEGORY_META[cat].shortLabel} ({categoryCounts[cat] ?? 0})
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full sm:max-w-sm">
                <Search className="w-3.5 h-3.5 text-[#64748B] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Filter tool, binary, chip..."
                  className="w-full pl-8 pr-3 py-1.5 rounded-lg bg-[#0A0F16] border border-[#2C3A4B] text-xs text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
                />
              </div>
            </div>

            {/* Tool grid */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3.5">
              {filteredTools.map((tool) => {
                const cmd = buildBleCommand(tool, cmdOpts);
                return (
                  <article
                    key={tool.id}
                    className="rounded-lg border border-[#24303D] bg-[#121923] p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Bluetooth className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                            <h3 className="text-sm font-display font-bold text-[#F8FAFC]">
                              {tool.name}
                            </h3>
                          </div>
                          <p className="text-[11px] font-mono text-[#7C91A7] mt-0.5">
                            {BLE_CATEGORY_META[tool.category].label} · pkg: {tool.packageName} · Lead: {tool.gotchiLead}
                          </p>
                        </div>
                        <span className="text-[10px] font-mono text-[#CBD5E1] bg-[#0B1017] border border-[#283546] px-2 py-0.5 rounded shrink-0">
                          {tool.osSupport.join(' / ')}
                        </span>
                      </div>
                      <p className="text-xs text-[#CBD5E1] leading-relaxed">{tool.summary}</p>
                      <p className="text-[11px] text-[#8CA0B5]">
                        <strong className="text-[#5EEAD4]">Defensive use:</strong> {tool.defensiveUse}
                      </p>
                      <p className="text-[11px] font-mono text-[#7C91A7]">
                        Hardware: {tool.hardwareHint.replace('{iface}', cmdOpts.iface || 'hci0')}
                      </p>
                    </div>

                    <div className="space-y-2">
                      <pre className="rounded bg-[#070B10] border border-[#1E293B] px-3 py-2 text-[11px] font-mono text-[#FDBA74] overflow-x-auto whitespace-nowrap">
                        $ {cmd}
                      </pre>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleRunInMonitor(tool)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded text-[11px] font-semibold bg-[#162230] hover:bg-[#1E2E42] border border-[#14B8A6]/50 text-[#5EEAD4] transition-colors"
                          >
                            <Terminal className="w-3 h-3" aria-hidden="true" />
                            {onOpenKaliCli ? 'Run in Kali CLI + Live Feed' : 'Log to Live Feed'}
                          </button>
                          <button
                            type="button"
                            onClick={() => void copyText(tool.id, cmd)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded text-[11px] font-medium bg-[#0B1017] hover:bg-[#161E28] border border-[#2C3A4B] text-[#CBD5E1] transition-colors"
                          >
                            {copiedId === tool.id ? (
                              <>
                                <Check className="w-3 h-3 text-[#22C55E]" aria-hidden="true" />
                                Copied
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" aria-hidden="true" />
                                Copy
                              </>
                            )}
                          </button>
                        </div>

                        {tool.repoUrl && (
                          <a
                            href={tool.repoUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-[#7DD3FC] hover:underline"
                          >
                            Docs / Source
                            <ExternalLink className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>

            {filteredTools.length === 0 && (
              <p className="text-sm text-[#8CA0B5] text-center py-6">
                No BLE tools matched "{query}". Try searching for "sniffle", "btmon", "ubertooth", or "nRF".
              </p>
            )}
          </>
        )}

        {subTab === 'variants' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#CBD5E1]">
                Side-by-side comparison of Great Scott Gadgets Ubertooth One against open-source and low-cost BLE sniffer alternatives.
              </p>
              <div className="flex flex-wrap gap-2">
                {onJumpToUbertooth && (
                  <button
                    type="button"
                    onClick={onJumpToUbertooth}
                    className="px-2.5 py-1 rounded text-xs font-medium border border-[#14B8A6]/50 text-[#5EEAD4] hover:bg-[#14B8A6]/10"
                  >
                    Open Ubertooth One Lab
                  </button>
                )}
                {onJumpToHeltec && (
                  <button
                    type="button"
                    onClick={onJumpToHeltec}
                    className="px-2.5 py-1 rounded text-xs font-medium border border-[#38BDF8]/50 text-[#7DD3FC] hover:bg-[#38BDF8]/10"
                  >
                    Open Heltec T114 BLE
                  </button>
                )}
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-[#24303D]">
              <table className="w-full text-left text-xs min-w-[760px]">
                <thead className="bg-[#0B1017] text-[11px] font-mono uppercase tracking-wider text-[#8CA0B5] border-b border-[#24303D]">
                  <tr>
                    <th className="px-3.5 py-2.5">Hardware</th>
                    <th className="px-3.5 py-2.5">USB ID / Chip</th>
                    <th className="px-3.5 py-2.5">BLE Spec</th>
                    <th className="px-3.5 py-2.5">Classic BT</th>
                    <th className="px-3.5 py-2.5">Specan</th>
                    <th className="px-3.5 py-2.5">Primary Tool</th>
                    <th className="px-3.5 py-2.5">Tier</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1E293B] bg-[#111721]">
                  {BLE_HARDWARE_VARIANTS.map((hw) => (
                    <tr key={hw.id} className="hover:bg-[#161F2C]">
                      <td className="px-3.5 py-3">
                        <div className="font-semibold text-[#F8FAFC]">{hw.name}</div>
                        <div className="text-[11px] text-[#8CA0B5] mt-0.5 max-w-[240px]">{hw.notes}</div>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[11px]">
                        <div className="text-[#FDBA74]">{hw.usbId}</div>
                        <div className="text-[#9FB0C3]">{hw.chipset}</div>
                      </td>
                      <td className="px-3.5 py-3 text-[#CBD5E1]">{hw.bleVersion}</td>
                      <td className="px-3.5 py-3 font-mono text-[11px]">
                        <span className={hw.classicBrEdr ? 'text-[#86EFAC]' : 'text-[#64748B]'}>
                          {hw.classicBrEdr ? 'Yes' : 'BLE Only'}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[11px]">
                        <span className={hw.spectrumAnalyzer ? 'text-[#5EEAD4]' : 'text-[#64748B]'}>
                          {hw.spectrumAnalyzer ? 'Yes' : 'No'}
                        </span>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[11px] text-[#7DD3FC]">
                        <div>{hw.primaryTool}</div>
                        <div className="text-[#64748B]">{hw.wiresharkDlt}</div>
                      </td>
                      <td className="px-3.5 py-3 font-mono text-[11px] text-[#F8FAFC] whitespace-nowrap">
                        {hw.approxTier}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {subTab === 'install' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['kali-debian', 'Kali / Debian / Pi OS'],
                    ['arch', 'Arch / BlackArch'],
                    ['macos', 'macOS (Homebrew)'],
                    ['termux', 'Android Termux'],
                  ] as const
                ).map(([os, label]) => (
                  <button
                    key={os}
                    type="button"
                    onClick={() => setInstallOs(os)}
                    className={`px-3 py-1.5 rounded-md text-xs font-medium border transition-colors ${
                      installOs === os
                        ? 'bg-[#14B8A6]/15 border-[#14B8A6]/70 text-[#5EEAD4]'
                        : 'bg-[#0B1017] border-[#24303D] text-[#9FB0C3] hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => void copyText('install-script', installScript)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded text-xs font-medium bg-[#161E28] border border-[#334155] text-[#CBD5E1] hover:text-white"
                >
                  {copiedId === 'install-script' ? <Check className="w-3.5 h-3.5 text-[#22C55E]" /> : <Copy className="w-3.5 h-3.5" />}
                  Copy
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      installScript,
                      `install_platypi_ble_suite_${installOs}.sh`,
                      'text/x-shellscript;charset=utf-8'
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Installer (.sh)
                </button>
              </div>
            </div>

            <pre className="rounded-lg bg-[#070B10] border border-[#24303D] p-4 text-xs font-mono text-[#E2E8F0] overflow-x-auto leading-relaxed">
              {installScript}
            </pre>

            <div className="space-y-2 pt-2 border-t border-[#222D3A]">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                  Unified Non-Root udev Rules (Ubertooth, nRF52840, TI CC2540/2652, Micro:bit, HackRF, ESP32)
                </h3>
                <button
                  type="button"
                  onClick={() =>
                    downloadTextFile(
                      BLE_SNIFFER_UDEV_RULES,
                      '99-platypi-ble-sniffers.rules',
                      'text/plain;charset=utf-8'
                    )
                  }
                  className="text-xs text-[#5EEAD4] hover:underline font-medium"
                >
                  Download .rules
                </button>
              </div>
              <pre className="rounded-lg bg-[#070B10] border border-[#24303D] p-4 text-[11px] font-mono text-[#CBD5E1] overflow-x-auto leading-relaxed">
                {BLE_SNIFFER_UDEV_RULES}
              </pre>
            </div>
          </div>
        )}

        {subTab === 'parser' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-[#CBD5E1]">
                Paste real output from <span className="font-mono text-[#FDBA74]">hcitool lescan</span> or <span className="font-mono text-[#FDBA74]">bluetoothctl devices</span> to deduplicate and inspect locally.
              </p>
              <button
                type="button"
                onClick={handleParseToMonitor}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-[#14B8A6] text-[#051412] hover:bg-[#0D9488]"
              >
                <Activity className="w-3.5 h-3.5" />
                Stream Parse to Live Feed
              </button>
            </div>
            <textarea
              value={parserInput}
              onChange={(e) => setParserInput(e.target.value)}
              rows={5}
              className="w-full rounded-lg bg-[#070B10] border border-[#2C3A4B] p-3 text-xs font-mono text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
            />
            <div className="rounded-lg border border-[#24303D] overflow-hidden">
              <div className="px-3.5 py-2 bg-[#0B1017] border-b border-[#24303D] text-xs font-mono text-[#5EEAD4]">
                Parsed Unique Devices ({parsedDevices.length})
              </div>
              {parsedDevices.length === 0 ? (
                <p className="p-4 text-xs text-[#8CA0B5]">No valid Bluetooth MAC rows detected.</p>
              ) : (
                <div className="divide-y divide-[#1E293B] bg-[#111721]">
                  {parsedDevices.map((dev) => (
                    <div key={dev.mac} className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs font-mono">
                      <div className="flex items-center gap-3">
                        <span className="text-[#FDBA74]">{dev.mac}</span>
                        <span className="text-[#F8FAFC] font-sans font-medium">{dev.name}</span>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-[11px] text-[#7C91A7]">{dev.source}</span>
                        <button
                          type="button"
                          onClick={() => setCmdOpts((p) => ({ ...p, targetMac: dev.mac }))}
                          className="text-[11px] font-sans text-[#5EEAD4] hover:underline"
                        >
                          Use as Target MAC
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {subTab === 'channels' && (
          <div className="space-y-3">
            <p className="text-xs text-[#CBD5E1]">
              Complete BLE 2.4 GHz channel plan (Channels 0–39). Primary advertising channels <span className="font-mono text-[#5EEAD4]">37 (2402 MHz)</span>, <span className="font-mono text-[#5EEAD4]">38 (2426 MHz)</span>, and <span className="font-mono text-[#5EEAD4]">39 (2480 MHz)</span> sit outside standard Wi-Fi 20 MHz channel centers to minimize interference.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-8 gap-2">
              {channelPlan.map((ch) => {
                const isAdv = ch.role === 'Advertising';
                return (
                  <div
                    key={ch.channel}
                    title={ch.wifiOverlapNote}
                    className={`rounded-lg border p-2 text-center font-mono ${
                      isAdv
                        ? 'bg-[#0C211F] border-[#14B8A6]/70 text-[#5EEAD4]'
                        : 'bg-[#0C1219] border-[#222D3A] text-[#CBD5E1]'
                    }`}
                  >
                    <div className="text-xs font-bold">CH {ch.channel}</div>
                    <div className="text-[10px] text-[#9FB0C3]">{ch.frequencyMhz} MHz</div>
                    <div className="text-[9px] uppercase tracking-wider mt-0.5">
                      {isAdv ? 'ADV' : 'DATA'}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
