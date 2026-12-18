import { CompanionId } from '../data/seedData';
import { OperationTallyReceipt, SkillDomainTrack } from './fieldOperationsEngine';

export type PhysicalToolType = 'wifi-adapter' | 'ble-ubertooth' | 'sdr-hackrf' | 'lora-node' | 'none';

export interface NextStepSuggestion {
  id: string;
  title: string;
  description: string;
  domainTrack: SkillDomainTrack;
  requiredTools: string[];
  requiredGotchis: CompanionId[];
  requiredSkillId: string;
  minGotchisNeeded: number;
  requiresPhysicalTool: boolean;
  physicalToolType: PhysicalToolType;
  physicalToolName?: string;
  recommendedTab: string;
  recommendedCliCommand?: string;
  // Computed runtime properties
  unlockedGotchiCount: number;
  hasEnoughGotchis: boolean;
  isPhysicalToolConnected: boolean;
  missionComplete: boolean;
  missingReason?: string;
}

export interface PhysicalAdaptersState {
  wifiAdapterBound: boolean;
  bleUbertoothConnected: boolean;
  sdrHackRfConnected: boolean;
  loraNodeConnected: boolean;
}

export function getOperationNextStepSuggestions(
  receipt: OperationTallyReceipt,
  skillMasteryMap: Record<string, number>,
  physicalAdapters: PhysicalAdaptersState
): NextStepSuggestion[] {
  const suggestions: Omit<
    NextStepSuggestion,
    'unlockedGotchiCount' | 'hasEnoughGotchis' | 'isPhysicalToolConnected' | 'missionComplete' | 'missingReason'
  >[] = [];

  // Tailor suggestions based on the domain track and skill ID of the completed operation
  if (receipt.domainTrack === 'wireless') {
    suggestions.push({
      id: `ns-wifi-deauth-${receipt.id}`,
      title: 'Advanced WPA3 Enterprise PMF & Deauth Resilience Audit',
      description: 'Execute targeted 802.11 management frame analysis and verify robust Protected Management Frames (PMF) across target APs.',
      domainTrack: 'wireless',
      requiredTools: ['Wireshark Npcap', 'Wireless Adapter Panel'],
      requiredGotchis: ['platygotchi', 'koalagotchi'],
      requiredSkillId: 'platy-sweep',
      minGotchisNeeded: 2,
      requiresPhysicalTool: true,
      physicalToolType: 'wifi-adapter',
      physicalToolName: 'External USB Wi-Fi Adapter (Monitor Mode · Alfa/Panda/RTL8812AU)',
      recommendedTab: 'radar',
      recommendedCliCommand: 'iw dev && airmon-ng',
    });

    suggestions.push({
      id: `ns-ble-ubertooth-${receipt.id}`,
      title: 'BLE Proximity Sniffing & GATT Beacon Audit',
      description: 'Capture 2.4GHz Bluetooth Low Energy baseband packets, identify hidden tracking beacons, and log device MAC associations.',
      domainTrack: 'wireless',
      requiredTools: ['Ubertooth One / BLE Dongle', 'BLE Audio Lab'],
      requiredGotchis: ['koalagotchi'],
      requiredSkillId: 'koala-hci',
      minGotchisNeeded: 1,
      requiresPhysicalTool: true,
      physicalToolType: 'ble-ubertooth',
      physicalToolName: 'Bluetooth / BLE Adapter (Ubertooth One / nRF52840 / USB HCI)',
      recommendedTab: 'ble-audio',
      recommendedCliCommand: 'bluetoothctl scan on',
    });
  } else if (receipt.domainTrack === 'analysis') {
    suggestions.push({
      id: `ns-owasp-audit-${receipt.id}`,
      title: 'Deep OWASP Header & TLS Cipher Suite Hardening Scan',
      description: 'Perform rigorous cryptographic audit of service TLS certificates, HSTS headers, and CSP security policies.',
      domainTrack: 'analysis',
      requiredTools: ['Kali CLI', 'Script Assistant Lab'],
      requiredGotchis: ['echidnagotchi', 'tassiegotchi'],
      requiredSkillId: 'echidna-owasp-headers',
      minGotchisNeeded: 2,
      requiresPhysicalTool: false,
      physicalToolType: 'none',
      recommendedTab: 'terminal',
      recommendedCliCommand: 'curl -I https://example.org',
    });

    suggestions.push({
      id: `ns-firmware-hex-${receipt.id}`,
      title: 'Embedded Firmware Magic Byte & GitHub Recon Tool Sweep',
      description: 'Dissect binary firmware dumps, decode SquashFS partitions, or launch Binwalk/Nuclei repositories from GitHub Tool Discovery.',
      domainTrack: 'analysis',
      requiredTools: ['Tools Arsenal', 'GitHub Repo Mastery'],
      requiredGotchis: ['wombatgotchi'],
      requiredSkillId: 'wombat-firmware-hex',
      minGotchisNeeded: 1,
      requiresPhysicalTool: false,
      physicalToolType: 'none',
      recommendedTab: 'tools',
    });
  } else {
    suggestions.push({
      id: `ns-firewall-defense-${receipt.id}`,
      title: 'Enterprise Firewall Inbound Rule & Akademia Cyber Range Check',
      description: 'Audit firewall profiles, block unauthorized inbound ports, and run defensive drills inside Akademia.',
      domainTrack: 'defense',
      requiredTools: ['System Control Center', 'Defense Lab'],
      requiredGotchis: ['gatorgotchi'],
      requiredSkillId: 'gator-iptables',
      minGotchisNeeded: 1,
      requiresPhysicalTool: false,
      physicalToolType: 'none',
      recommendedTab: 'defense',
    });

    suggestions.push({
      id: `ns-rf-sdr-${receipt.id}`,
      title: 'Sub-GHz RF Spectrum Sweep & Signal Anomaly Decoupling',
      description: 'Scan 300MHz–928MHz ISM bands for unauthorized telemetry signals, keyfob replays, and rogue transmitters.',
      domainTrack: 'wireless',
      requiredTools: ['Radar Skymap', 'Sub-GHz Inspector'],
      requiredGotchis: ['gatorgotchi', 'platygotchi'],
      requiredSkillId: 'platy-sdr',
      minGotchisNeeded: 2,
      requiresPhysicalTool: true,
      physicalToolType: 'sdr-hackrf',
      physicalToolName: 'HackRF One / RTL-SDR / Flipper Zero (Sub-GHz SDR)',
      recommendedTab: 'radar',
      recommendedCliCommand: 'rtl_433 -V || hackrf_info',
    });
  }

  // Always add a general Squad Joint Mission suggestion pointing to Akademia 6v6 Range
  suggestions.push({
    id: `ns-squad-joint-${receipt.id}`,
    title: 'Akademia 6v6 Cyber Warfare & Squad Joint Operation',
    description: 'Deploy your companion squad into Akademia Cyber Warfare Range, CTF Arena, or Field Drills for automated skill progression.',
    domainTrack: receipt.domainTrack,
    requiredTools: ['Akademia Cyber Range', 'Gotchi Squad Ops'],
    requiredGotchis: ['platygotchi', 'koalagotchi', 'gatorgotchi', 'dingogotchi'],
    requiredSkillId: receipt.skillId,
    minGotchisNeeded: 2,
    requiresPhysicalTool: false,
    physicalToolType: 'none',
    recommendedTab: 'akademia',
  });

  return suggestions.map((s) => {
    // Check how many required Gotchis have skill mastery points or baseline squad readiness
    let unlockedCount = 0;
    for (const gid of s.requiredGotchis) {
      const compositePoints = skillMasteryMap[`${gid}:${s.requiredSkillId}`];
      const basePoints = skillMasteryMap[s.requiredSkillId];
      // Companion is counted ready if they have recorded mastery >= 0 explicitly or belong to active roster
      const isUnlocked =
        typeof compositePoints === 'number'
          ? compositePoints >= 0
          : typeof basePoints === 'number'
          ? basePoints >= 0
          : true;
      if (isUnlocked) {
        unlockedCount += 1;
      }
    }
    const hasEnoughGotchis = unlockedCount >= s.minGotchisNeeded;

    let isPhysicalConnected = true;
    if (s.requiresPhysicalTool) {
      if (s.physicalToolType === 'wifi-adapter') isPhysicalConnected = physicalAdapters.wifiAdapterBound;
      else if (s.physicalToolType === 'ble-ubertooth') isPhysicalConnected = physicalAdapters.bleUbertoothConnected;
      else if (s.physicalToolType === 'sdr-hackrf') isPhysicalConnected = physicalAdapters.sdrHackRfConnected;
      else if (s.physicalToolType === 'lora-node') isPhysicalConnected = physicalAdapters.loraNodeConnected;
    }

    const missionComplete = hasEnoughGotchis && isPhysicalConnected;

    let missingReason: string | undefined = undefined;
    if (!hasEnoughGotchis) {
      missingReason = `Needs ${s.minGotchisNeeded} Gotchis with skill unlocked (currently ${unlockedCount})`;
    } else if (!isPhysicalConnected) {
      missingReason = `Required physical tool (${s.physicalToolName}) is not checked off in Hardware Gear.`;
    }

    return {
      ...s,
      unlockedGotchiCount: unlockedCount,
      hasEnoughGotchis,
      isPhysicalToolConnected: isPhysicalConnected,
      missionComplete,
      missingReason,
    };
  });
}
