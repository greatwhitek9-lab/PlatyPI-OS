import { RANGE_SCENARIOS, type RangeScenarioId } from './cyberRangeEngine';

export type TutorialTopologyMode =
  | '6v6-sandbox'
  | '6v6-real-lab'
  | '1v1-pvp'
  | 'two-player-sandbox';

export type TutorialMatchPhase = 'initial' | 'contested' | 'red-push';

export type TutorialTeamLens = 'all' | 'blue' | 'red';

export type TopologyNodeKind =
  | 'target'
  | 'real-host'
  | 'hub'
  | 'blue-operator'
  | 'red-operator'
  | 'gate'
  | 'drill'
  | 'safety';

export type TopologyEdgeKind =
  | 'mesh'
  | 'attack'
  | 'defense'
  | 'heartbeat'
  | 'gate'
  | 'safety';

export interface SquadAssignmentSlot {
  id: string;
  callsignCode: string;
  team: 'blue' | 'red';
  role: string;
  toolKit: string;
  assignedNodeId: string;
  assignedNodeName: string;
  objective: string;
}

export interface TopologyNodeView {
  id: string;
  label: string;
  shortLabel: string;
  role: string;
  ip: string;
  x: number;
  y: number;
  kind: TopologyNodeKind;
  owner: 'blue' | 'red' | 'neutral';
  idsLevel: 0 | 1 | 2;
  patched: boolean;
  alertActive: boolean;
  beaconActive: boolean;
  exposedPorts?: string;
  blueAction: string;
  redAction: string;
  recommendedTool: string;
  placementTip: string;
  assignedSquadIds: string[];
}

export interface TopologyEdgeView {
  id: string;
  from: string;
  to: string;
  kind: TopologyEdgeKind;
  label: string;
  active: boolean;
}

export interface TutorialTopologyDiagramModel {
  mode: TutorialTopologyMode;
  scenarioId: RangeScenarioId;
  scenarioName: string;
  subnetLabel: string;
  title: string;
  subtitle: string;
  viewBox: { width: number; height: number };
  nodes: TopologyNodeView[];
  edges: TopologyEdgeView[];
  squadBlue: SquadAssignmentSlot[];
  squadRed: SquadAssignmentSlot[];
  defaultSelectedId: string;
  keyTakeaways: string[];
  phaseLabel: string;
}

const BLUE_ROLE_TEMPLATES = [
  { code: 'B1', role: 'SOC Lead', tool: 'Wazuh + Sysmon', objective: 'Coordinate callouts & triage IDS alerts across nodes' },
  { code: 'B2', role: 'IDS Engineer', tool: 'Suricata + Zeek', objective: 'Deploy Tier 1 -> Tier 2 IDS sensors on perimeter/pivot' },
  { code: 'B3', role: 'Patch Lead', tool: 'Wazuh + Sysmon', objective: 'Close discovered flaws before Red completes analysis' },
  { code: 'B4', role: 'Threat Hunter', tool: 'Nmap + Wireshark', objective: 'Audit hidden vulns & verify exposed private ports' },
  { code: 'B5', role: 'IR Reclaim', tool: 'Ghidra', objective: 'Remediate footholds & trigger IR Reclaim on lost nodes' },
  { code: 'B6', role: 'Vault Guard', tool: 'John the Ripper', objective: 'Protect credential stores & harden core services' },
] as const;

const RED_ROLE_TEMPLATES = [
  { code: 'R1', role: 'Recon Scout', tool: 'Nmap + Wireshark', objective: 'Fingerprint services & open ports from subnet edge' },
  { code: 'R2', role: 'Web / API Ops', tool: 'Burp / ZAP', objective: 'Target API auth & portal flaws for fast initial foothold' },
  { code: 'R3', role: 'Cred Auditor', tool: 'John the Ripper', objective: 'Crack legacy service hashes & pivot toward bastion' },
  { code: 'R4', role: 'Exploit Lead', tool: 'Metasploit', objective: 'Drive flaw validation to 100% and flip node ownership' },
  { code: 'R5', role: 'Binary / OT', tool: 'Ghidra', objective: 'Analyze embedded firmware & high-value core flaws' },
  { code: 'R6', role: 'Persist Lead', tool: 'Metasploit', objective: 'Fortify captured nodes to slow down Blue IR Reclaim' },
] as const;

const WIRELESS_DRILLS = [
  {
    id: 'drill-rogue-ap',
    label: 'Rogue AP',
    shortLabel: 'Rogue AP',
    role: 'Evil-Twin & BSSID Verification',
    ip: 'Sandbox #1',
    x: 41,
    y: 33,
    blueAction: 'Cross-check BSSID/OUI whitelist and verify WPA3 beacon integrity.',
    redAction: 'Simulated rogue beacon frame injected inside sandbox only.',
    recommendedTool: 'Nmap + Wireshark',
    placementTip: 'No real RF transmissions occur; both operators classify synthetic beacon frames.',
  },
  {
    id: 'drill-pmkid',
    label: 'PMKID Hygiene',
    shortLabel: 'PMKID',
    role: 'WPA2/WPA3 Key Policy Drill',
    ip: 'Sandbox #2',
    x: 60,
    y: 31,
    blueAction: 'Audit passphrase entropy, enforce WPA3-SAE & rotate PSK policies.',
    redAction: 'Simulated handshake capture metadata prompts defensive scoring.',
    recommendedTool: 'John the Ripper',
    placementTip: 'Rewards accurate mitigation selection and response speed (+XP on completion).',
  },
  {
    id: 'drill-ble-gatt',
    label: 'BLE GATT Audit',
    shortLabel: 'BLE GATT',
    role: 'Peripheral Pairing & Privacy',
    ip: 'Sandbox #3',
    x: 79,
    y: 33,
    blueAction: 'Identify unauthenticated GATT characteristics & enable pairing locks.',
    redAction: 'Synthetic service UUID dump used to test operator triage accuracy.',
    recommendedTool: 'Koala BLE Monitor',
    placementTip: 'Pairs smoothly with real Discoveries learning without sending BLE writes.',
  },
  {
    id: 'drill-deauth',
    label: 'Deauth Shield',
    shortLabel: 'Deauth',
    role: '802.11w PMF Mitigation',
    ip: 'Sandbox #4',
    x: 50,
    y: 47,
    blueAction: 'Detect forged management-frame bursts and enable 802.11w PMF.',
    redAction: 'Synthetic management frame spike measures Blue alert recognition.',
    recommendedTool: 'Suricata + Zeek',
    placementTip: 'Demonstrates why Protected Management Frames neutralize spoofed disconnects.',
  },
  {
    id: 'drill-rf-hygiene',
    label: 'Channel Hygiene',
    shortLabel: 'RF Hygiene',
    role: 'Spectrum & AP Isolation Drill',
    ip: 'Sandbox #5',
    x: 70,
    y: 47,
    blueAction: 'Tune tx power, isolate guest VLANs, and document baseline noise floor.',
    redAction: 'Synthetic overlap anomaly tests joint Co-op or 1v1 Duel triage.',
    recommendedTool: 'Wazuh + Sysmon',
    placementTip: 'Completing all 5 rounds unlocks +32 XP for your active Gotchi companion.',
  },
] as const;

export function getScenarioSafe(scenarioId: RangeScenarioId) {
  return RANGE_SCENARIOS.find((s) => s.id === scenarioId) ?? RANGE_SCENARIOS[0];
}

function getSubnetPrefix(defaultSubnet: string): string {
  const base = defaultSubnet.split('/')[0] ?? '10.42.0.0';
  const parts = base.split('.');
  if (parts.length === 4) {
    return `${parts[0]}.${parts[1]}.${parts[2]}`;
  }
  return '10.42.0';
}

const NODE_SHORT_NAMES: Record<string, string> = {
  'Container Registry': 'Container Reg.',
  'Telemetry Historian': 'Historian DB',
  'Clinical Firewall': 'Clinical FW',
  'Field Access Point': 'Field AP',
  'EHR Patient Portal': 'EHR Portal',
};

function shortenNodeName(name: string): string {
  const mapped = NODE_SHORT_NAMES[name.trim()];
  if (mapped) return mapped;
  const cleaned = name.replace(/\s*&\s*/g, ' / ').trim();
  if (cleaned.length <= 16) return cleaned;
  const words = cleaned.split(/\s+/).filter((w) => w !== '/' && w !== '&');
  if (words.length >= 2) {
    const firstTwo = `${words[0]} ${words[1]}`;
    if (firstTwo.length <= 16) return firstTwo;
    return words[0].slice(0, 16);
  }
  return cleaned.slice(0, 16).trim();
}

function getPhaseLabel(phase: TutorialMatchPhase): string {
  if (phase === 'initial') return '00:00 Start (Blue Controls All)';
  if (phase === 'contested') return 'Mid-Match (Contested Perimeter)';
  return 'Red Push (Critical Breach)';
}

function buildTargetPhaseState(index: number, total: number, phase: TutorialMatchPhase): {
  owner: 'blue' | 'red';
  idsLevel: 0 | 1 | 2;
  patched: boolean;
  alertActive: boolean;
} {
  if (phase === 'initial') {
    return {
      owner: 'blue',
      idsLevel: index === 0 ? 1 : 0,
      patched: false,
      alertActive: false,
    };
  }
  if (phase === 'contested') {
    if (total === 3) {
      if (index === 0) return { owner: 'red', idsLevel: 2, patched: false, alertActive: true };
      if (index === 1) return { owner: 'blue', idsLevel: 1, patched: true, alertActive: true };
      return { owner: 'blue', idsLevel: 1, patched: false, alertActive: false };
    }
    if (index === 0) return { owner: 'red', idsLevel: 2, patched: false, alertActive: true };
    if (index === 1) return { owner: 'blue', idsLevel: 2, patched: true, alertActive: false };
    if (index === 2) return { owner: 'red', idsLevel: 1, patched: false, alertActive: true };
    if (index === 3) return { owner: 'blue', idsLevel: 1, patched: true, alertActive: false };
    return { owner: 'blue', idsLevel: 1, patched: false, alertActive: false };
  }
  // red-push
  if (total === 3) {
    if (index === 0) return { owner: 'red', idsLevel: 2, patched: false, alertActive: true };
    if (index === 1) return { owner: 'red', idsLevel: 1, patched: false, alertActive: true };
    return { owner: 'blue', idsLevel: 2, patched: true, alertActive: true };
  }
  if (index === 0) return { owner: 'red', idsLevel: 2, patched: false, alertActive: true };
  if (index === 1) return { owner: 'red', idsLevel: 1, patched: false, alertActive: true };
  if (index === 2) return { owner: 'red', idsLevel: 2, patched: false, alertActive: true };
  if (index === 3) return { owner: 'blue', idsLevel: 2, patched: true, alertActive: true };
  if (index === 4) return { owner: total === 6 ? 'red' : 'blue', idsLevel: 1, patched: false, alertActive: true };
  return { owner: 'blue', idsLevel: 2, patched: true, alertActive: false };
}

export function buildTutorialTopology(
  mode: TutorialTopologyMode,
  scenarioId: RangeScenarioId,
  phase: TutorialMatchPhase,
  teamLens: TutorialTeamLens = 'all'
): TutorialTopologyDiagramModel {
  const scenario = getScenarioSafe(scenarioId);
  const viewBox = { width: 120, height: 72 };
  const phaseLabel = getPhaseLabel(phase);

  if (mode === '6v6-sandbox') {
    // 5-node scenario blueprint in center framed by 6 Blue slots (left) and 6 Red slots (right)
    const sandboxPositions = [
      { x: 34, y: 38 }, // Edge
      { x: 54, y: 20 }, // Mid Top
      { x: 54, y: 56 }, // Mid Bottom
      { x: 78, y: 22 }, // Vault / Back Top
      { x: 85, y: 49 }, // Core Bottom
    ];
    const targetNodes: TopologyNodeView[] = scenario.nodes.map((tpl, idx) => {
      const state = buildTargetPhaseState(idx, scenario.nodes.length, phase);
      const pos = sandboxPositions[idx] ?? {
        x: Math.round(28 + tpl.x * 0.64),
        y: Math.round(10 + tpl.y * 0.56),
      };
      const assignedBlueIds = BLUE_ROLE_TEMPLATES
        .filter((_, bIdx) => bIdx % scenario.nodes.length === idx || (idx === 0 && bIdx === 5))
        .map((b) => b.code);
      const assignedRedIds = RED_ROLE_TEMPLATES
        .filter((_, rIdx) => rIdx % scenario.nodes.length === idx || (idx === 4 && rIdx === 5))
        .map((r) => r.code);
      return {
        id: tpl.id,
        label: tpl.name,
        shortLabel: shortenNodeName(tpl.name),
        role: tpl.role,
        ip: tpl.ip,
        x: pos.x,
        y: pos.y,
        kind: 'target',
        owner: state.owner,
        idsLevel: state.idsLevel,
        patched: state.patched,
        alertActive: state.alertActive,
        beaconActive: false,
        exposedPorts: idx === 0 ? '22, 80, 443' : idx === 1 ? '88, 389, 443' : idx === 2 ? '80, 443, 8080' : idx === 3 ? '22, 5432' : '22, 443, 9100',
        blueAction: idx === 0
          ? 'Deploy Tier 1 -> Tier 2 IDS first to spot Red recon scans early.'
          : 'Audit hidden flaws, patch critical CVEs, or trigger IR Reclaim if flipped.',
        redAction: idx === 0
          ? 'Recon perimeter ports, advance exploit progress, then pivot inward.'
          : 'Analyze discovered flaw to 100%, capture node, then Fortify Hold.',
        recommendedTool: scenario.recommendedTools[idx % scenario.recommendedTools.length] ?? 'Nmap + Wireshark',
        placementTip: `Lane ${idx + 1} of 5 inside ${scenario.defaultSubnet}. Edge starts with Tier 1 IDS; all 5 nodes begin Blue-owned.`,
        assignedSquadIds: [...assignedBlueIds, ...assignedRedIds],
      };
    });

    const squadBlue: SquadAssignmentSlot[] = BLUE_ROLE_TEMPLATES.map((tpl, idx) => {
      const target = targetNodes[idx === 5 ? 0 : idx % targetNodes.length];
      return {
        id: tpl.code,
        callsignCode: tpl.code,
        team: 'blue',
        role: tpl.role,
        toolKit: tpl.tool,
        assignedNodeId: target.id,
        assignedNodeName: target.label,
        objective: tpl.objective,
      };
    });

    const squadRed: SquadAssignmentSlot[] = RED_ROLE_TEMPLATES.map((tpl, idx) => {
      const target = targetNodes[idx === 5 ? targetNodes.length - 1 : idx % targetNodes.length];
      return {
        id: tpl.code,
        callsignCode: tpl.code,
        team: 'red',
        role: tpl.role,
        toolKit: tpl.tool,
        assignedNodeId: target.id,
        assignedNodeName: target.label,
        objective: tpl.objective,
      };
    });

    const blueOperatorNodes: TopologyNodeView[] = squadBlue.map((slot, idx) => ({
      id: slot.id,
      label: `${slot.callsignCode} · ${slot.role}`,
      shortLabel: slot.callsignCode,
      role: `Blue Squad · ${slot.role}`,
      ip: `Defender Slot ${idx + 1}`,
      x: 10,
      y: 12 + idx * 10,
      kind: 'blue-operator',
      owner: 'blue',
      idsLevel: 0,
      patched: false,
      alertActive: false,
      beaconActive: false,
      blueAction: slot.objective,
      redAction: 'Defends against Red pivot attempts on assigned target node.',
      recommendedTool: slot.toolKit,
      placementTip: `Recommended default assignment: ${slot.assignedNodeName}. Coordinate on 2.5s cooldowns.`,
      assignedSquadIds: [slot.assignedNodeId],
    }));

    const redOperatorNodes: TopologyNodeView[] = squadRed.map((slot, idx) => ({
      id: slot.id,
      label: `${slot.callsignCode} · ${slot.role}`,
      shortLabel: slot.callsignCode,
      role: `Red Squad · ${slot.role}`,
      ip: `Attacker Slot ${idx + 1}`,
      x: 110,
      y: 12 + idx * 10,
      kind: 'red-operator',
      owner: 'red',
      idsLevel: 0,
      patched: false,
      alertActive: false,
      beaconActive: false,
      blueAction: 'Watch IDS alerts generated by this operator role.',
      redAction: slot.objective,
      recommendedTool: slot.toolKit,
      placementTip: `Recommended primary pressure lane: ${slot.assignedNodeName}.`,
      assignedSquadIds: [slot.assignedNodeId],
    }));

    const edges: TopologyEdgeView[] = [];
    const seen = new Set<string>();
    scenario.nodes.forEach((tpl) => {
      tpl.linksTo.forEach((otherId) => {
        const key = [tpl.id, otherId].sort().join('::');
        if (!seen.has(key)) {
          seen.add(key);
          edges.push({
            id: `mesh-${key}`,
            from: tpl.id,
            to: otherId,
            kind: 'mesh',
            label: 'Internal Lab Link',
            active: true,
          });
        }
      });
    });

    if (teamLens !== 'red') {
      squadBlue.forEach((slot) => {
        edges.push({
          id: `def-${slot.id}-${slot.assignedNodeId}`,
          from: slot.id,
          to: slot.assignedNodeId,
          kind: 'defense',
          label: `${slot.callsignCode} defends`,
          active: phase !== 'initial' || slot.callsignCode === 'B1' || slot.callsignCode === 'B2',
        });
      });
    }
    if (teamLens !== 'blue') {
      squadRed.forEach((slot) => {
        edges.push({
          id: `atk-${slot.id}-${slot.assignedNodeId}`,
          from: slot.id,
          to: slot.assignedNodeId,
          kind: 'attack',
          label: `${slot.callsignCode} targets`,
          active: phase !== 'initial' || slot.callsignCode === 'R1' || slot.callsignCode === 'R2',
        });
      });
    }

    return {
      mode,
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      subnetLabel: scenario.defaultSubnet,
      title: `6v6 Full Platoon — Sandboxed Range (${scenario.name})`,
      subtitle: '5 synthetic target nodes contested by 6 Blue defenders (left) and 6 Red attackers (right) over /ws/cyber-range.',
      viewBox,
      nodes: [...targetNodes, ...blueOperatorNodes, ...redOperatorNodes],
      edges,
      squadBlue,
      squadRed,
      defaultSelectedId: targetNodes[0]?.id ?? 'edge-gw',
      keyTakeaways: [
        'All 2v2–6v6 Sandboxed Range matches place 5 scenario nodes with randomized hidden flaws each round.',
        'Assign Blue specialists (IDS + Patch + IR) across Edge, Mid, and Core so no single lane falls uncontested.',
        'Red gains momentum by coordinating Recon -> Flaw Analysis (100%) -> Capture -> Fortify Hold.',
      ],
      phaseLabel,
    };
  }

  if (mode === '6v6-real-lab') {
    const prefix = getSubnetPrefix(scenario.defaultSubnet);
    const hubNode: TopologyNodeView = {
      id: 'platypi-hub',
      label: 'PlatyPi Server Hub',
      shortLabel: 'PlatyPi Hub',
      role: 'Authoritative Room & Heartbeat Engine',
      ip: 'Host :3000 (/ws + /api)',
      x: 60,
      y: 11,
      kind: 'hub',
      owner: 'neutral',
      idsLevel: 0,
      patched: false,
      alertActive: false,
      beaconActive: true,
      exposedPorts: '3000 (HTTP / WS)',
      blueAction: 'Tracks 5s king.txt heartbeats from every enrolled defending machine.',
      redAction: 'Accepts recovered PLATY-KOTH-XXXX-XXXX flag submissions.',
      recommendedTool: 'PlatyPi OS Server',
      placementTip: 'All 12 operators point to the same Raspberry Pi 5, Windows PC, or hosted server URL.',
      assignedSquadIds: ['H1', 'H2', 'H3', 'H4', 'H5', 'H6'],
    };

    const hostTemplates = [
      { id: 'H1', name: 'Host 1 · Edge Pi/GW', octet: 11, os: 'PlatyPi OS / Pi 5', ports: '22, 80, 443', x: 20, y: 31 },
      { id: 'H2', name: 'Host 2 · Auth Server', octet: 12, os: 'Windows Server', ports: '88, 389, 445', x: 48, y: 31 },
      { id: 'H3', name: 'Host 3 · Web/API Box', octet: 21, os: 'Kali / Debian', ports: '80, 443, 8080', x: 20, y: 47 },
      { id: 'H4', name: 'Host 4 · File/DB Host', octet: 22, os: 'Ubuntu / Debian', ports: '22, 5432', x: 48, y: 47 },
      { id: 'H5', name: 'Host 5 · OT / Lab Node', octet: 31, os: 'Parrot / Linux', ports: '22, 502, 1883', x: 20, y: 62 },
      { id: 'H6', name: 'Host 6 · Core Admin', octet: 32, os: 'Windows 11 SecOps', ports: '22, 443, 3389', x: 48, y: 62 },
    ];

    const hostNodes: TopologyNodeView[] = hostTemplates.map((h, idx) => {
      const state = buildTargetPhaseState(idx, 6, phase);
      return {
        id: h.id,
        label: h.name,
        shortLabel: h.id + ' · ' + h.name.split('·')[1].trim(),
        role: `Enrolled Blue Host (${h.os})`,
        ip: `${prefix}.${h.octet}`,
        x: h.x,
        y: h.y,
        kind: 'real-host',
        owner: state.owner,
        idsLevel: state.idsLevel,
        patched: state.patched,
        alertActive: state.alertActive,
        beaconActive: true,
        exposedPorts: h.ports,
        blueAction: 'Run Host Beacon (.sh / .ps1), patch real services, and click Remediate & Reclaim.',
        redAction: 'Enumerate real private IP ports, read flag.txt / edit king.txt to claim node.',
        recommendedTool: BLUE_ROLE_TEMPLATES[idx]?.tool ?? 'Wazuh + Sysmon',
        placementTip: 'Enroll using private RFC1918 or Tailscale/WireGuard IP (100.64.0.0/10). Public IPs are blocked.',
        assignedSquadIds: [`B${idx + 1}`, `R${idx + 1}`],
      };
    });

    const redTemplates = [
      { id: 'R1', x: 86, y: 28, octet: 101 },
      { id: 'R2', x: 108, y: 28, octet: 102 },
      { id: 'R3', x: 86, y: 45, octet: 103 },
      { id: 'R4', x: 108, y: 45, octet: 104 },
      { id: 'R5', x: 86, y: 62, octet: 105 },
      { id: 'R6', x: 108, y: 62, octet: 106 },
    ];

    const redNodes: TopologyNodeView[] = redTemplates.map((r, idx) => {
      const tpl = RED_ROLE_TEMPLATES[idx];
      return {
        id: r.id,
        label: `${r.id} · ${tpl.role}`,
        shortLabel: `${r.id} · ${tpl.role.split(' ')[0]}`,
        role: `Red Lab Machine (${tpl.role})`,
        ip: `${prefix}.${r.octet}`,
        x: r.x,
        y: r.y,
        kind: 'red-operator',
        owner: 'red',
        idsLevel: 0,
        patched: false,
        alertActive: false,
        beaconActive: false,
        blueAction: 'Monitor host auth/IDS logs for unauthorized attempts from this lab peer.',
        redAction: tpl.objective,
        recommendedTool: tpl.tool,
        placementTip: 'Connect over isolated lab VLAN, hotspot, or WireGuard/Tailscale mesh.',
        assignedSquadIds: [`H${idx + 1}`],
      };
    });

    const squadBlue: SquadAssignmentSlot[] = BLUE_ROLE_TEMPLATES.map((tpl, idx) => ({
      id: tpl.code,
      callsignCode: tpl.code,
      team: 'blue',
      role: tpl.role,
      toolKit: tpl.tool,
      assignedNodeId: hostNodes[idx].id,
      assignedNodeName: hostNodes[idx].label,
      objective: `Defends ${hostNodes[idx].ip} & keeps beacon healthy`,
    }));

    const squadRed: SquadAssignmentSlot[] = RED_ROLE_TEMPLATES.map((tpl, idx) => ({
      id: tpl.code,
      callsignCode: tpl.code,
      team: 'red',
      role: tpl.role,
      toolKit: tpl.tool,
      assignedNodeId: hostNodes[idx].id,
      assignedNodeName: hostNodes[idx].label,
      objective: tpl.objective,
    }));

    const edges: TopologyEdgeView[] = [];
    if (teamLens !== 'red') {
      hostNodes.forEach((h) => {
        edges.push({
          id: `hb-${h.id}`,
          from: h.id,
          to: 'platypi-hub',
          kind: 'heartbeat',
          label: '5s king.txt beacon',
          active: true,
        });
      });
    }
    if (teamLens !== 'blue') {
      redNodes.forEach((r, idx) => {
        const target = hostNodes[idx];
        edges.push({
          id: `vpn-atk-${r.id}-${target.id}`,
          from: r.id,
          to: target.id,
          kind: 'attack',
          label: 'LAN/VPN lab traffic',
          active: phase !== 'initial' || idx < 2,
        });
      });
    }

    return {
      mode,
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      subnetLabel: `${scenario.defaultSubnet} / Tailscale`,
      title: `6v6 Real-Machine Lab — Host Beacons & Private Subnet`,
      subtitle: 'Up to 6 real defending Blue hosts running platypi_host_beacon (.sh / .ps1) contested by 6 Red machines over private LAN or WireGuard/Tailscale.',
      viewBox,
      nodes: [hubNode, ...hostNodes, ...redNodes],
      edges,
      squadBlue,
      squadRed,
      defaultSelectedId: 'H1',
      keyTakeaways: [
        'Each defending host enrolls a private RFC1918 (10.x / 172.16–31.x / 192.168.x) or Tailscale IP (100.64.0.0/10).',
        'Host Beacon writes ~/.platypi-koth/flag.txt & reports king.txt to /api/multiplayer/rooms/:code/host-heartbeat every 5 seconds.',
        'Public internet targets are strictly rejected by the room validator for safe authorized lab play.',
      ],
      phaseLabel,
    };
  }

  if (mode === '1v1-pvp') {
    // Strictly mirrors generateScenarioNodes() when teamSize === 1: [nodes[0], nodes[1], nodes[4]]
    const picked = [scenario.nodes[0], scenario.nodes[1], scenario.nodes[4]].filter(Boolean);
    const coords = [
      { x: 38, y: 45 },
      { x: 60, y: 20 },
      { x: 82, y: 45 },
    ];
    const targetNodes: TopologyNodeView[] = picked.map((tpl, idx) => {
      const state = buildTargetPhaseState(idx, 3, phase);
      return {
        id: tpl.id,
        label: tpl.name,
        shortLabel: shortenNodeName(tpl.name),
        role: `${idx === 0 ? 'Edge' : idx === 1 ? 'Mid' : 'Core'} · ${tpl.role}`,
        ip: tpl.ip,
        x: coords[idx].x,
        y: coords[idx].y,
        kind: 'target',
        owner: state.owner,
        idsLevel: state.idsLevel,
        patched: state.patched,
        alertActive: state.alertActive,
        beaconActive: false,
        exposedPorts: idx === 0 ? '22, 80, 443' : idx === 1 ? '88, 389, 443' : '22, 443, 9100',
        blueAction: idx === 0
          ? 'Keep Tier 1–2 IDS active on Edge so Red cannot flip silently.'
          : 'Balance patching Mid vs defending Core to hold 2 of 3 nodes at 00:00.',
        redAction: idx === 0
          ? 'Capture Edge first or feint toward Mid to force Blue cooldown burn.'
          : 'Split defender attention across triangle links to hold 2+ nodes.',
        recommendedTool: scenario.recommendedTools[idx % scenario.recommendedTools.length] ?? 'Metasploit',
        placementTip: `1v1 Duel automatically collapses the 5-node map into 3 nodes (Edge, Mid, Core) so solo players stay in constant action.`,
        assignedSquadIds: ['B1', 'R1'],
      };
    });

    const blueNode: TopologyNodeView = {
      id: 'B1',
      label: 'B1 · Blue Duelist',
      shortLabel: 'Blue (1)',
      role: 'Solo Defender (All 3 Nodes)',
      ip: 'Operator 1 (Blue)',
      x: 12,
      y: 41,
      kind: 'blue-operator',
      owner: 'blue',
      idsLevel: 0,
      patched: false,
      alertActive: false,
      beaconActive: false,
      blueAction: 'Hold at least 2 of 3 nodes at 00:00 using Audit, IDS, Patch & IR Reclaim.',
      redAction: 'Single defender on 2.5s global cooldown — force multi-node pressure.',
      recommendedTool: 'Wazuh + Sysmon',
      placementTip: 'Solo defender starts owning all 3 nodes with Edge protected by Tier 1 IDS.',
      assignedSquadIds: targetNodes.map((n) => n.id),
    };

    const redNode: TopologyNodeView = {
      id: 'R1',
      label: 'R1 · Red Duelist',
      shortLabel: 'Red (1)',
      role: 'Solo Attacker (All 3 Nodes)',
      ip: 'Operator 2 (Red)',
      x: 108,
      y: 41,
      kind: 'red-operator',
      owner: 'red',
      idsLevel: 0,
      patched: false,
      alertActive: false,
      beaconActive: false,
      blueAction: 'Watch alert rings to predict which node Red is pushing to 100%.',
      redAction: 'Recon, analyze flaws to 100%, capture 2 of 3 nodes, and Fortify Hold.',
      recommendedTool: 'Metasploit',
      placementTip: 'Only 2 captures are required to take the majority lead in a 1v1 duel.',
      assignedSquadIds: targetNodes.map((n) => n.id),
    };

    const edges: TopologyEdgeView[] = [
      { id: 'tri-0-1', from: targetNodes[0].id, to: targetNodes[1].id, kind: 'mesh', label: 'Edge <-> Mid', active: true },
      { id: 'tri-1-2', from: targetNodes[1].id, to: targetNodes[2].id, kind: 'mesh', label: 'Mid <-> Core', active: true },
      { id: 'tri-0-2', from: targetNodes[0].id, to: targetNodes[2].id, kind: 'mesh', label: 'Edge <-> Core', active: true },
    ];
    if (teamLens !== 'red') {
      edges.push(
        { id: 'b-edge', from: 'B1', to: targetNodes[0].id, kind: 'defense', label: 'Blue covers Edge', active: true },
        { id: 'b-mid', from: 'B1', to: targetNodes[1].id, kind: 'defense', label: 'Blue covers Mid', active: phase === 'contested' || phase === 'red-push' }
      );
    }
    if (teamLens !== 'blue') {
      edges.push(
        { id: 'r-core', from: 'R1', to: targetNodes[2].id, kind: 'attack', label: 'Red pressures Core', active: phase === 'red-push' },
        { id: 'r-edge', from: 'R1', to: targetNodes[0].id, kind: 'attack', label: 'Red probes Edge', active: true }
      );
    }

    return {
      mode,
      scenarioId: scenario.id,
      scenarioName: scenario.name,
      subnetLabel: scenario.defaultSubnet,
      title: `1v1 PvP Duel — Tight 3-Node Triangle (${scenario.name})`,
      subtitle: 'Exact 1v1 layout generated by cyberRangeEngine (Edge, Mid, Core) — fast head-to-head control without 5-host sprawl.',
      viewBox,
      nodes: [...targetNodes, blueNode, redNode],
      edges,
      squadBlue: [
        {
          id: 'B1',
          callsignCode: 'B1',
          team: 'blue',
          role: 'Solo Defender',
          toolKit: 'Wazuh + Sysmon',
          assignedNodeId: targetNodes[0].id,
          assignedNodeName: targetNodes[0].label,
          objective: 'Hold 2+ nodes until 00:00 (Edge, Mid, Core).',
        },
      ],
      squadRed: [
        {
          id: 'R1',
          callsignCode: 'R1',
          team: 'red',
          role: 'Solo Attacker',
          toolKit: 'Metasploit',
          assignedNodeId: targetNodes[2].id,
          assignedNodeName: targetNodes[2].label,
          objective: 'Flip 2+ nodes to Red before the timer expires.',
        },
      ],
      defaultSelectedId: targetNodes[1]?.id ?? targetNodes[0].id,
      keyTakeaways: [
        'Setting Team Size to 1v1 reduces any scenario to 3 nodes: Edge (index 0), Mid (index 1), and Core (index 4).',
        'Holding just 2 of 3 nodes wins at 00:00; equal counts settle by cumulative control seconds.',
        'Great for rapid 2-minute or 5-minute matches against AI Bots (Rookie, Analyst, Apex) or a human rival.',
      ],
      phaseLabel,
    };
  }

  // two-player-sandbox
  const opA: TopologyNodeView = {
    id: 'op-a',
    label: 'Operator A (Gotchi)',
    shortLabel: 'Operator A',
    role: 'Primary Trainee / Blue Analyst',
    ip: 'Seat 1 · Human',
    x: 15,
    y: 36,
    kind: 'blue-operator',
    owner: 'blue',
    idsLevel: 0,
    patched: false,
    alertActive: false,
    beaconActive: false,
    blueAction: 'Assign Callsign + Gotchi Companion, check synthetic-sandbox consent, and opt in.',
    redAction: 'Cannot start rounds until Operator B also passes the Consent Gate.',
    recommendedTool: 'Training Hub Sandbox',
    placementTip: 'Co-op builds shared defense accuracy; 1v1 Duel compares accuracy and response speed.',
    assignedSquadIds: ['consent-gate'],
  };

  const opB: TopologyNodeView = {
    id: 'op-b',
    label: 'Operator B (Human / AI)',
    shortLabel: 'Operator B',
    role: 'Partner or AI Opponent (Rookie / Analyst / Apex)',
    ip: 'Seat 2 · Human/AI',
    x: 105,
    y: 36,
    kind: 'red-operator',
    owner: phase === 'initial' ? 'neutral' : 'red',
    idsLevel: 0,
    patched: false,
    alertActive: false,
    beaconActive: false,
    blueAction: 'Partner joins collaboratively in Co-op Blue-Team mode.',
    redAction: 'Challenges Operator A on identical synthetic rounds in Analyst Duel mode.',
    recommendedTool: 'Human or AI Bot',
    placementTip: 'Play solo anytime by selecting an AI Opponent difficulty right inside the Training Hub.',
    assignedSquadIds: ['consent-gate'],
  };

  const gateNode: TopologyNodeView = {
    id: 'consent-gate',
    label: 'Mutual Opt-In Gate',
    shortLabel: 'Opt-In Gate',
    role: 'Safety & Scope Verification Lock',
    ip: 'Both Seats Required',
    x: 60,
    y: 12,
    kind: 'gate',
    owner: phase === 'initial' ? 'neutral' : 'blue',
    idsLevel: 0,
    patched: phase !== 'initial',
    alertActive: false,
    beaconActive: true,
    blueAction: 'Unlocks Start Training Session only once Operator A and Operator B both opt in.',
    redAction: 'Blocks unconsented sessions and records consent timestamps in the JSON log.',
    recommendedTool: 'Consent Verification',
    placementTip: 'Located inside Akademia -> Training Hub -> 2-Player Sandbox.',
    assignedSquadIds: ['op-a', 'op-b'],
  };

  const safetyNode: TopologyNodeView = {
    id: 'emergency-stop',
    label: 'Emergency Stop & Log',
    shortLabel: 'Stop & JSON Log',
    role: 'Instant Lock & Audit Export',
    ip: 'platypi_training_log_<CODE>.json',
    x: 60,
    y: 62,
    kind: 'safety',
    owner: phase === 'red-push' ? 'red' : 'neutral',
    idsLevel: 0,
    patched: false,
    alertActive: phase === 'red-push',
    beaconActive: false,
    blueAction: 'Either operator can click STOP SESSION IMMEDIATELY to freeze rounds and export transcript.',
    redAction: 'All round decisions and safety stops persist locally for review.',
    recommendedTool: 'JSON Transcript Export',
    placementTip: 'Zero real packets are transmitted; designed for safe classroom and home drills.',
    assignedSquadIds: ['op-a', 'op-b'],
  };

  const drillNodes: TopologyNodeView[] = WIRELESS_DRILLS.map((d, idx) => ({
    id: d.id,
    label: d.label,
    shortLabel: d.shortLabel,
    role: d.role,
    ip: d.ip,
    x: d.x,
    y: d.y,
    kind: 'drill',
    owner: phase === 'initial' ? 'neutral' : phase === 'contested' ? (idx < 3 ? 'blue' : 'neutral') : idx < 4 ? 'blue' : 'red',
    idsLevel: 0,
    patched: phase !== 'initial' && idx < 3,
    alertActive: phase === 'red-push' && idx === 4,
    beaconActive: false,
    blueAction: d.blueAction,
    redAction: d.redAction,
    recommendedTool: d.recommendedTool,
    placementTip: d.placementTip,
    assignedSquadIds: ['op-a', 'op-b'],
  }));

  const edges: TopologyEdgeView[] = [
    { id: 'gate-a', from: 'op-a', to: 'consent-gate', kind: 'gate', label: 'A opts in', active: true },
    { id: 'gate-b', from: 'op-b', to: 'consent-gate', kind: 'gate', label: 'B opts in', active: true },
    { id: 'a-d1', from: 'op-a', to: 'drill-rogue-ap', kind: 'defense', label: 'Co-op / Duel input', active: phase !== 'initial' },
    { id: 'a-d4', from: 'op-a', to: 'drill-deauth', kind: 'defense', label: 'Co-op / Duel input', active: phase !== 'initial' },
    { id: 'b-d3', from: 'op-b', to: 'drill-ble-gatt', kind: 'attack', label: 'Partner / Bot input', active: phase !== 'initial' },
    { id: 'b-d5', from: 'op-b', to: 'drill-rf-hygiene', kind: 'attack', label: 'Partner / Bot input', active: phase !== 'initial' },
    { id: 'd1-d2', from: 'drill-rogue-ap', to: 'drill-pmkid', kind: 'mesh', label: 'Next Round', active: true },
    { id: 'd2-d3', from: 'drill-pmkid', to: 'drill-ble-gatt', kind: 'mesh', label: 'Next Round', active: true },
    { id: 'd3-d5', from: 'drill-ble-gatt', to: 'drill-rf-hygiene', kind: 'mesh', label: 'Next Round', active: true },
    { id: 'd4-d5', from: 'drill-deauth', to: 'drill-rf-hygiene', kind: 'mesh', label: 'Final Round', active: true },
    { id: 'stop-a', from: 'emergency-stop', to: 'op-a', kind: 'safety', label: 'Instant freeze', active: phase === 'red-push' },
    { id: 'stop-b', from: 'emergency-stop', to: 'op-b', kind: 'safety', label: 'Instant freeze', active: phase === 'red-push' },
  ];

  return {
    mode,
    scenarioId: scenario.id,
    scenarioName: '2-Player Wireless Sandbox',
    subnetLabel: '100% Synthetic · Zero Real RF',
    title: '2-Player Wireless Training Arena — Consent Gate & 5 Drills',
    subtitle: 'Pair two human operators or play vs AI Bot inside a locked synthetic sandbox with instant emergency stop and JSON log export.',
    viewBox,
    nodes: [opA, opB, gateNode, ...drillNodes, safetyNode],
    edges,
    squadBlue: [
      {
        id: 'op-a',
        callsignCode: 'A',
        team: 'blue',
        role: 'Operator A',
        toolKit: 'Active Gotchi',
        assignedNodeId: 'drill-rogue-ap',
        assignedNodeName: '5 Wireless Drills',
        objective: 'Complete all 5 drills with high accuracy for +32 XP.',
      },
    ],
    squadRed: [
      {
        id: 'op-b',
        callsignCode: 'B',
        team: 'red',
        role: 'Human / AI Bot',
        toolKit: 'Rookie / Analyst / Apex',
        assignedNodeId: 'drill-ble-gatt',
        assignedNodeName: '5 Wireless Drills',
        objective: 'Collaborate (Co-op) or compete head-to-head (Duel).',
      },
    ],
    defaultSelectedId: 'consent-gate',
    keyTakeaways: [
      'Start Training Session stays locked until both Operator A and Operator B confirm the Mutual Opt-In Consent Gate.',
      'All 5 wireless drills run purely on synthetic frames — safe for workshops, classrooms, and remote pairs.',
      'Either operator can hit STOP SESSION IMMEDIATELY to freeze the match and download platypi_training_log_<CODE>.json.',
    ],
    phaseLabel,
  };
}
