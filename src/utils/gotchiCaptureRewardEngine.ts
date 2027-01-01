/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Pure reward & defensive-alert routing engine linking real wireless captures,
 * BLE GATT inspections, firmware triage, and network logs to specialist Gotchi
 * XP, squad progression assists, and passive Defense Lab advisories.
 */

import type { CaptureRecord, CompanionId, DefenseEvent } from '../data/seedData';

export interface GotchiXpAward {
  companionId: CompanionId;
  xp: number;
  role: 'lead' | 'assist';
  reason: string;
}

export interface CaptureGotchiRouting {
  domainLabel: string;
  awards: GotchiXpAward[];
  summaryText: string;
}

const DISPLAY_NAMES: Record<CompanionId, string> = {
  platygotchi: 'Platygotchi',
  koalagotchi: 'Koalagotchi',
  gatorgotchi: 'Gatorgotchi',
  dingogotchi: 'Dingogotchi',
  echidnagotchi: 'Echidnagotchi',
  wombatgotchi: 'Wombatgotchi',
  tassiegotchi: 'Tassiegotchi',
  cassogotchi: 'CassoGotchi',
  netgotchi: 'Netgotchi',
};

function buildHaystack(capture: CaptureRecord): string {
  return [
    capture.protocol,
    capture.filename,
    capture.folder,
    capture.summary,
    capture.sourceLabel,
    capture.wiresharkFilter,
    capture.framePreview,
  ]
    .filter(Boolean)
    .join(' ')
    .toLowerCase();
}

export function routeCaptureToGotchiSquad(capture: CaptureRecord): CaptureGotchiRouting {
  const hay = buildHaystack(capture);
  const proto = String(capture.protocol ?? '').toUpperCase();

  const hasThreatHint = /\b(deauth|disassoc|rogue|evil.?twin|spoof|arp|mitm|downgrade|open\s+ap|unencrypted|flood)\b/i.test(hay);
  const isBle = proto.includes('BLE') || /\b(gatt|hci|bluetooth|btatt|btle|ubertooth|heltec|audio|a2dp)\b/i.test(hay);
  const isNetwork = /\b(vlan|bgp|arp|ethernet|router|openwrt|subnet|icmp|dhcp|switch|mitm)\b/i.test(hay);
  const isFirmware = /\b(uf2|elf|squashfs|firmware|bootloader|uart|jtag|spi|flash)\b/i.test(hay);
  const isOsintTelemetry = /\b(ads-b|adsb|dns|spf|dmarc|sdr|sub-ghz|rtl_433|noaa|ais|telemetry)\b/i.test(hay);

  let domainLabel = 'Wireless RF & Packet Ops';
  let awards: GotchiXpAward[];

  if (isBle) {
    domainLabel = 'Bluetooth & Audio';
    awards = [
      {
        companionId: 'koalagotchi',
        xp: 20,
        role: 'lead',
        reason: `Koalagotchi logged BLE capture ${capture.filename} (+20 XP).`,
      },
      {
        companionId: hasThreatHint ? 'gatorgotchi' : 'platygotchi',
        xp: 8,
        role: 'assist',
        reason: hasThreatHint
          ? `Gatorgotchi screened BLE capture ${capture.filename} for anomalies (+8 XP assist).`
          : `Platygotchi indexed BLE frames from ${capture.filename} (+8 XP assist).`,
      },
    ];
  } else if (isFirmware) {
    domainLabel = 'Hardware & Firmware';
    awards = [
      {
        companionId: 'wombatgotchi',
        xp: 18,
        role: 'lead',
        reason: `Wombatgotchi triaged hardware capture ${capture.filename} (+18 XP).`,
      },
      {
        companionId: 'echidnagotchi',
        xp: 8,
        role: 'assist',
        reason: `Echidnagotchi reviewed security headers/integrity for ${capture.filename} (+8 XP assist).`,
      },
    ];
  } else if (isNetwork) {
    domainLabel = 'Network & Routing';
    awards = [
      {
        companionId: 'cassogotchi',
        xp: 18,
        role: 'lead',
        reason: `CassoGotchi mapped network capture ${capture.filename} (+18 XP).`,
      },
      {
        companionId: 'gatorgotchi',
        xp: hasThreatHint ? 12 : 8,
        role: 'assist',
        reason: `Gatorgotchi audited LAN integrity in ${capture.filename} (+${hasThreatHint ? 12 : 8} XP assist).`,
      },
    ];
  } else if (isOsintTelemetry) {
    domainLabel = 'OSINT & Telemetry';
    awards = [
      {
        companionId: 'platygotchi',
        xp: 16,
        role: 'lead',
        reason: `Platygotchi captured telemetry in ${capture.filename} (+16 XP).`,
      },
      {
        companionId: 'dingogotchi',
        xp: 10,
        role: 'assist',
        reason: `Dingogotchi enriched metadata from ${capture.filename} (+10 XP assist).`,
      },
    ];
  } else {
    domainLabel = 'Wireless RF & Packet Ops';
    awards = [
      {
        companionId: 'platygotchi',
        xp: 18,
        role: 'lead',
        reason: `Platygotchi logged ${capture.filename} into ${capture.folder} (+18 XP).`,
      },
      ...(hasThreatHint
        ? [
            {
              companionId: 'gatorgotchi' as const,
              xp: 12,
              role: 'assist' as const,
              reason: `Gatorgotchi flagged defensive signals inside ${capture.filename} (+12 XP assist).`,
            },
          ]
        : [
            {
              companionId: 'echidnagotchi' as const,
              xp: 6,
              role: 'assist' as const,
              reason: `Echidnagotchi cross-checked capture hygiene for ${capture.filename} (+6 XP assist).`,
            },
          ]),
    ];
  }

  const summaryText =
    awards.map((a) => `${DISPLAY_NAMES[a.companionId]} +${a.xp} XP`).join(' · ') +
    ` (${domainLabel})`;

  return { domainLabel, awards, summaryText };
}

function resolveDefenseChannel(capture: CaptureRecord): DefenseEvent['channel'] {
  const hay = buildHaystack(capture);
  if (capture.protocol === 'BLE' || /\b(ble|bluetooth|gatt|hci)\b/i.test(hay)) return 'BLE';
  if (/\b(arp|mitm|vlan|router|subnet|network|lan)\b/i.test(hay)) return 'Network';
  if (/\b(usb|firmware|uf2|serial)\b/i.test(hay)) return 'USB';
  return 'Wi-Fi';
}

/**
 * Generates a passive DefenseEvent ONLY when real capture metadata exhibits
 * a concrete wireless/network hygiene risk. Clean captures return null.
 */
export function deriveDefenseEventFromCapture(capture: CaptureRecord): DefenseEvent | null {
  const hay = buildHaystack(capture);
  const ts = capture.timestamp || new Date().toISOString().slice(11, 16);
  const channel = resolveDefenseChannel(capture);

  if (/\b(deauth|disassoc|flood)\b/i.test(hay)) {
    return {
      id: `def-auto-deauth-${capture.id}`,
      severity: 'Alert',
      title: `Disconnect Frame Activity in ${capture.filename}`,
      channel,
      timestamp: ts,
      explanation: `Saved capture metadata references deauthentication or disassociation activity (${capture.summary}).`,
      recommendedAction:
        'Open Gatorgotchi Threat Monitor to verify rates and confirm 802.11w PMF (Protected Management Frames) is enforced on managed APs.',
      resolved: false,
    };
  }

  if (/\b(evil.?twin|downgrade|spoof|arp conflict|mitm)\b/i.test(hay)) {
    return {
      id: `def-auto-spoof-${capture.id}`,
      severity: 'Alert',
      title: `Potential Spoofing / MITM Indicator (${capture.filename})`,
      channel,
      timestamp: ts,
      explanation: `Capture metadata indicates possible rogue AP downgrade, spoofing, or ARP conflict (${capture.summary}).`,
      recommendedAction:
        'Cross-check authorized BSSIDs and gateway MAC entries in Gatorgotchi Threat Monitor before trusting this network.',
      resolved: false,
    };
  }

  if (/\b(open\s+(?:wi-?fi|ap|network|hotspot)|unencrypted|wep)\b/i.test(hay)) {
    return {
      id: `def-auto-open-${capture.id}`,
      severity: 'Advisory',
      title: `Unencrypted / Legacy Wireless Observed (${capture.filename})`,
      channel,
      timestamp: ts,
      explanation: `Capture references an open or legacy unencrypted wireless network (${capture.summary}).`,
      recommendedAction:
        'Avoid sending credentials over unencrypted Wi-Fi, enable VPN/TLS everywhere, and migrate managed APs to WPA2-AES or WPA3-SAE.',
      resolved: false,
    };
  }

  return null;
}

export function getCompanionDisplayLabel(id: CompanionId): string {
  return DISPLAY_NAMES[id] ?? id;
}
