/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * OpenWrt Travel Router Setup Engine
 * Generates hardened, injection-safe UCI configurations and idempotent deployment
 * scripts for pocket OpenWrt travel routers (GL.iNet, Raspberry Pi 5, generic 23.05+).
 */

export type TravelRouterPresetId =
  | 'gl-mt3000'
  | 'gl-axt1800'
  | 'gl-mt2500'
  | 'gl-ar750s'
  | 'rpi5-openwrt'
  | 'generic-openwrt';

export type TravelUplinkMode =
  | 'wwan-repeater'
  | 'eth-wan'
  | 'usb-tether'
  | 'wireguard-only';

export type TravelWifiSecurity = 'sae' | 'sae-mixed' | 'psk2';

export type TravelDnsProvider =
  | 'quad9'
  | 'cloudflare'
  | 'mullvad'
  | 'custom';

export interface OpenWrtTravelRouterPreset {
  id: TravelRouterPresetId;
  name: string;
  chipset: string;
  formFactor: string;
  ports: string;
  hasWifi: boolean;
  hasUsb: boolean;
  defaultApBand: '2g' | '5g' | '6g';
  defaultCountry: string;
  wanDevice: string;
  lanBridgeDevice: string;
  recommendedPackages: string[];
  officialFirmwareUrl: string;
  notes: string;
}

export const OPENWRT_TRAVEL_ROUTER_PRESETS: OpenWrtTravelRouterPreset[] = [
  {
    id: 'gl-mt3000',
    name: 'GL.iNet Beryl AX (GL-MT3000)',
    chipset: 'MediaTek MT7981B (Filogic 820)',
    formFactor: 'Pocket Wi-Fi 6 AX3000',
    ports: '2.5G WAN · 1G LAN · USB 3.0',
    hasWifi: true,
    hasUsb: true,
    defaultApBand: '5g',
    defaultCountry: 'US',
    wanDevice: 'eth0',
    lanBridgeDevice: 'eth1',
    recommendedPackages: ['luci', 'travelmate', 'wireguard-tools', 'luci-proto-wireguard'],
    officialFirmwareUrl: 'https://openwrt.org/toh/gl.inet/gl-mt3000',
    notes: 'High-throughput pocket Wi-Fi 6 travel router with hardware WireGuard performance and USB 3.0 tethering.',
  },
  {
    id: 'gl-axt1800',
    name: 'GL.iNet Slate AX (GL-AXT1800)',
    chipset: 'Qualcomm IPQ6000',
    formFactor: 'Pocket Wi-Fi 6 AX1800',
    ports: '1G WAN · 2×1G LAN · USB 3.0 · microSD',
    hasWifi: true,
    hasUsb: true,
    defaultApBand: '5g',
    defaultCountry: 'US',
    wanDevice: 'eth0',
    lanBridgeDevice: 'eth1 eth2',
    recommendedPackages: ['luci', 'travelmate', 'wireguard-tools', 'luci-proto-wireguard'],
    officialFirmwareUrl: 'https://firmware-selector.openwrt.org/',
    notes: 'Dual-LAN gigabit travel router with strong 5 GHz repeater stability for multi-device hotel desks.',
  },
  {
    id: 'gl-mt2500',
    name: 'GL.iNet Brume 2 (GL-MT2500)',
    chipset: 'MediaTek MT7981B (Filogic 820)',
    formFactor: 'Wired Pocket VPN Gateway',
    ports: '2.5G WAN · 1G LAN · USB 3.0',
    hasWifi: false,
    hasUsb: true,
    defaultApBand: '5g',
    defaultCountry: 'US',
    wanDevice: 'eth0',
    lanBridgeDevice: 'eth1',
    recommendedPackages: ['luci', 'wireguard-tools', 'luci-proto-wireguard'],
    officialFirmwareUrl: 'https://openwrt.org/toh/gl.inet/gl-mt2500',
    notes: 'No built-in Wi-Fi radio; ideal as a wired Ethernet/USB-tether WireGuard gateway paired with a travel AP.',
  },
  {
    id: 'gl-ar750s',
    name: 'GL.iNet Slate (GL-AR750S)',
    chipset: 'Qualcomm QCA9563 + QCA9887',
    formFactor: 'Compact AC750 Dual-Band',
    ports: '1G WAN · 2×1G LAN · USB 2.0 · microSD',
    hasWifi: true,
    hasUsb: true,
    defaultApBand: '5g',
    defaultCountry: 'US',
    wanDevice: 'eth0.2',
    lanBridgeDevice: 'eth0.1',
    recommendedPackages: ['luci', 'travelmate', 'wireguard-tools', 'luci-proto-wireguard'],
    officialFirmwareUrl: 'https://openwrt.org/toh/gl.inet/gl-ar750s_ext',
    notes: 'Ultra-compact OpenWrt classic with dual radios (2.4 GHz + 5 GHz) for simultaneous hotel STA + private AP.',
  },
  {
    id: 'rpi5-openwrt',
    name: 'Raspberry Pi 5 (OpenWrt Gateway)',
    chipset: 'Broadcom BCM2712',
    formFactor: 'SBC Travel Gateway',
    ports: '1G eth0 · USB 3.0 Wi-Fi/Tether',
    hasWifi: true,
    hasUsb: true,
    defaultApBand: '5g',
    defaultCountry: 'US',
    wanDevice: 'eth1',
    lanBridgeDevice: 'eth0',
    recommendedPackages: ['luci', 'travelmate', 'wireguard-tools', 'luci-proto-wireguard', 'kmod-usb-net-rtl8152'],
    officialFirmwareUrl: 'https://openwrt.org/toh/raspberry_pi_foundation/raspberry_pi',
    notes: 'Uses Pi 5 Ethernet + USB Ethernet/Wi-Fi adapter for high-CPU WireGuard, DoH, and travel lab routing.',
  },
  {
    id: 'generic-openwrt',
    name: 'Generic OpenWrt 23.05+ / 24.10+',
    chipset: 'Any Supported SoC',
    formFactor: 'Custom / Flashable Router',
    ports: 'wan · br-lan · optional USB',
    hasWifi: true,
    hasUsb: true,
    defaultApBand: '5g',
    defaultCountry: 'US',
    wanDevice: 'wan',
    lanBridgeDevice: 'lan1 lan2',
    recommendedPackages: ['luci', 'travelmate', 'wireguard-tools', 'luci-proto-wireguard'],
    officialFirmwareUrl: 'https://firmware-selector.openwrt.org/',
    notes: 'Standard DSA/UCI template compatible with most OpenWrt 23.05+ and 24.10+ targets.',
  },
];

export interface TravelRouterConfig {
  presetId: TravelRouterPresetId;
  uplinkMode: TravelUplinkMode;
  hostname: string;
  lanSubnetPrefix: string;
  privateSsid: string;
  privatePassphrase: string;
  wifiSecurity: TravelWifiSecurity;
  countryCode: string;
  apBand: '2g' | '5g' | '6g';
  apChannel: string;
  macRandomize: boolean;
  isolateClients: boolean;
  upstreamSsid: string;
  upstreamPassphrase: string;
  enableWireguard: boolean;
  wgKillSwitch: boolean;
  wgInterfaceAddress: string;
  wgEndpointHost: string;
  wgEndpointPort: number;
  wgPeerPublicKey: string;
  wgPrivateKeyPlaceholder: string;
  dnsProvider: TravelDnsProvider;
  customDnsIp: string;
  enableDoh: boolean;
  enableTravelmate: boolean;
}

export const DEFAULT_TRAVEL_ROUTER_CONFIG: TravelRouterConfig = {
  presetId: 'gl-mt3000',
  uplinkMode: 'wwan-repeater',
  hostname: 'platypi-travel',
  lanSubnetPrefix: '192.168.88',
  privateSsid: 'PlatyPi-Travel-5G',
  privatePassphrase: 'ChangeThisTravelKey2026!',
  wifiSecurity: 'sae-mixed',
  countryCode: 'US',
  apBand: '5g',
  apChannel: 'auto',
  macRandomize: true,
  isolateClients: false,
  upstreamSsid: '',
  upstreamPassphrase: '',
  enableWireguard: true,
  wgKillSwitch: true,
  wgInterfaceAddress: '10.64.10.2/32',
  wgEndpointHost: 'vpn.example.net',
  wgEndpointPort: 51820,
  wgPeerPublicKey: 'REPLACE_WITH_PEER_PUBLIC_KEY=',
  wgPrivateKeyPlaceholder: 'REPLACE_WITH_CLIENT_PRIVATE_KEY=',
  dnsProvider: 'quad9',
  customDnsIp: '9.9.9.9',
  enableDoh: true,
  enableTravelmate: true,
};

export interface TravelRouterValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export interface TravelRouterChecklistStep {
  id: string;
  title: string;
  detail: string;
  command?: string;
}

export interface TravelRouterGeneratedAssets {
  setupScriptSh: string;
  networkUci: string;
  wirelessUci: string;
  firewallUci: string;
  dhcpUci: string;
  travelmateUci: string;
  checklist: TravelRouterChecklistStep[];
}

const DNS_PROVIDER_MAP: Record<Exclude<TravelDnsProvider, 'custom'>, { label: string; ips: string[]; dohUrl: string }> = {
  quad9: {
    label: 'Quad9 (Filtered DNSSEC)',
    ips: ['9.9.9.9', '149.112.112.112'],
    dohUrl: 'https://dns.quad9.net/dns-query',
  },
  cloudflare: {
    label: 'Cloudflare (1.1.1.1)',
    ips: ['1.1.1.1', '1.0.0.1'],
    dohUrl: 'https://cloudflare-dns.com/dns-query',
  },
  mullvad: {
    label: 'Mullvad (No-Log DoH)',
    ips: ['194.242.2.2'],
    dohUrl: 'https://dns.mullvad.net/dns-query',
  },
};

export function getTravelRouterPreset(presetId: TravelRouterPresetId): OpenWrtTravelRouterPreset {
  return (
    OPENWRT_TRAVEL_ROUTER_PRESETS.find((p) => p.id === presetId) ??
    OPENWRT_TRAVEL_ROUTER_PRESETS[0]
  );
}

/**
 * Escapes a value for single-quoted OpenWrt UCI strings and strips control characters.
 */
export function sanitizeUciValue(raw: string): string {
  return String(raw ?? '')
    .replace(/[\r\n\0]/g, '')
    .replace(/'/g, "'\\''")
    .trim();
}

export function isValidIpv4SubnetPrefix(prefix: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(prefix.trim());
  if (!m) return false;
  const a = Number(m[1]);
  const b = Number(m[2]);
  const c = Number(m[3]);
  if ([a, b, c].some((n) => !Number.isInteger(n) || n < 0 || n > 255)) return false;
  return (
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168)
  );
}

export function isValidIpv4Address(ip: string): boolean {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(ip.trim());
  if (!m) return false;
  return m.slice(1).every((part) => {
    const n = Number(part);
    return Number.isInteger(n) && n >= 0 && n <= 255;
  });
}

export function validateTravelRouterConfig(cfg: TravelRouterConfig): TravelRouterValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const preset = getTravelRouterPreset(cfg.presetId);

  if (!/^[a-zA-Z0-9-]{2,32}$/.test(cfg.hostname.trim())) {
    errors.push('Router hostname must be 2–32 letters, numbers, or hyphens.');
  }
  if (!isValidIpv4SubnetPrefix(cfg.lanSubnetPrefix)) {
    errors.push('LAN subnet prefix must be a private RFC1918 /24 prefix (e.g. 192.168.88 or 10.44.0).');
  }
  if (preset.hasWifi) {
    if (cfg.privateSsid.trim().length < 1 || cfg.privateSsid.trim().length > 32) {
      errors.push('Private Wi-Fi SSID must be 1–32 characters.');
    }
    if (cfg.privatePassphrase.length < 8 || cfg.privatePassphrase.length > 63) {
      errors.push('Private Wi-Fi passphrase must be 8–63 characters for WPA2/WPA3.');
    }
    if (cfg.privatePassphrase === DEFAULT_TRAVEL_ROUTER_CONFIG.privatePassphrase) {
      warnings.push('Replace the default Wi-Fi passphrase placeholder before traveling.');
    }
  } else if (cfg.uplinkMode === 'wwan-repeater') {
    warnings.push(`${preset.name} has no built-in Wi-Fi radio; attach a USB Wi-Fi adapter or choose Wired Ethernet / USB Tether.`);
  }

  if (!/^[A-Z]{2}$/.test(cfg.countryCode.trim().toUpperCase())) {
    errors.push('Country code must be a 2-letter ISO code (e.g. US, GB, DE, AU).');
  }

  if (cfg.dnsProvider === 'custom' && !isValidIpv4Address(cfg.customDnsIp)) {
    errors.push('Custom DNS IP must be a valid IPv4 address.');
  }

  if (cfg.enableWireguard || cfg.uplinkMode === 'wireguard-only') {
    if (!Number.isInteger(cfg.wgEndpointPort) || cfg.wgEndpointPort < 1 || cfg.wgEndpointPort > 65535) {
      errors.push('WireGuard endpoint port must be between 1 and 65535.');
    }
    if (!cfg.wgEndpointHost.trim()) {
      errors.push('WireGuard endpoint host or IP is required when WireGuard is enabled.');
    }
    if (!/^\d{1,3}(\.\d{1,3}){3}\/\d{1,2}$/.test(cfg.wgInterfaceAddress.trim())) {
      errors.push('WireGuard interface address must be CIDR format (e.g. 10.64.10.2/32).');
    }
    if (cfg.wgPrivateKeyPlaceholder.includes('REPLACE_WITH_')) {
      warnings.push('Insert your real WireGuard client private key and peer public key before deploying.');
    }
  }

  if (cfg.lanSubnetPrefix.trim() === '192.168.1') {
    warnings.push('192.168.1.x commonly conflicts with hotel routers and ISP modems — prefer 192.168.88.x or 10.44.0.x.');
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

function getDnsServers(cfg: TravelRouterConfig): { ips: string[]; dohUrl: string | null } {
  if (cfg.dnsProvider === 'custom') {
    const clean = isValidIpv4Address(cfg.customDnsIp) ? cfg.customDnsIp.trim() : '9.9.9.9';
    return { ips: [clean], dohUrl: null };
  }
  const entry = DNS_PROVIDER_MAP[cfg.dnsProvider];
  return { ips: entry.ips, dohUrl: cfg.enableDoh ? entry.dohUrl : null };
}

export function generateTravelNetworkUci(cfg: TravelRouterConfig): string {
  const preset = getTravelRouterPreset(cfg.presetId);
  const routerIp = `${cfg.lanSubnetPrefix.trim()}.1`;
  const useWg = cfg.enableWireguard || cfg.uplinkMode === 'wireguard-only';
  const dns = getDnsServers(cfg);
  const dnsListLines = dns.ips.map((ip) => `\tlist dns '${sanitizeUciValue(ip)}'`).join('\n');
  const lanPorts = preset.lanBridgeDevice.split(/\s+/).filter(Boolean);
  const bridgePorts = lanPorts.map((p) => `\tlist ports '${sanitizeUciValue(p)}'`).join('\n');

  const lines: string[] = [
    '# /etc/config/network — OpenWrt Travel Router (PlatyPi OS)',
    `# Target Preset: ${preset.name} | Uplink Mode: ${cfg.uplinkMode}`,
    '',
    "config interface 'loopback'",
    "\toption device 'lo'",
    "\toption proto 'static'",
    "\toption ipaddr '127.0.0.1'",
    "\toption netmask '255.0.0.0'",
    '',
    "config globals 'globals'",
    "\toption ula_prefix 'fd42:8844:1020::/48'",
    '',
    "config device",
    "\toption name 'br-lan'",
    "\toption type 'bridge'",
    bridgePorts,
    '',
    "config interface 'lan'",
    "\toption device 'br-lan'",
    "\toption proto 'static'",
    `\toption ipaddr '${sanitizeUciValue(routerIp)}'`,
    "\toption netmask '255.255.255.0'",
    "\toption ip6assign '60'",
    '',
    "config interface 'wan'",
    `\toption device '${sanitizeUciValue(preset.wanDevice)}'`,
    "\toption proto 'dhcp'",
    "\toption peerdns '0'",
    dnsListLines,
  ];

  if (cfg.macRandomize) {
    lines.push('');
    lines.push('# Optional: randomize upstream WAN MAC at boot (avoid static hotel tracking)');
    lines.push("# Run `openssl rand -hex 6 | sed 's/\\(..\\)/\\1:/g; s/:$//'` and set on wan device.");
  }

  if (cfg.uplinkMode === 'wwan-repeater') {
    lines.push('');
    lines.push("config interface 'wwan'");
    lines.push("\toption proto 'dhcp'");
    lines.push("\toption peerdns '0'");
    lines.push(dnsListLines);
  }

  if (cfg.uplinkMode === 'usb-tether') {
    lines.push('');
    lines.push("config interface 'tether'");
    lines.push("\toption device 'usb0'");
    lines.push("\toption proto 'dhcp'");
    lines.push("\toption peerdns '0'");
    lines.push(dnsListLines);
  }

  if (useWg) {
    lines.push('');
    lines.push("config interface 'wg0'");
    lines.push("\toption proto 'wireguard'");
    lines.push(`\toption private_key '${sanitizeUciValue(cfg.wgPrivateKeyPlaceholder)}'`);
    lines.push(`\tlist addresses '${sanitizeUciValue(cfg.wgInterfaceAddress)}'`);
    lines.push(dnsListLines);
    lines.push('');
    lines.push("config wireguard_wg0 'peer_travel'");
    lines.push("\toption description 'PlatyPi Travel VPN Exit'");
    lines.push(`\toption public_key '${sanitizeUciValue(cfg.wgPeerPublicKey)}'`);
    lines.push("\tlist allowed_ips '0.0.0.0/0'");
    lines.push("\tlist allowed_ips '::/0'");
    lines.push("\toption route_allowed_ips '1'");
    lines.push(`\toption endpoint_host '${sanitizeUciValue(cfg.wgEndpointHost)}'`);
    lines.push(`\toption endpoint_port '${cfg.wgEndpointPort}'`);
    lines.push("\toption persistent_keepalive '25'");
  }

  return `${lines.join('\n')}\n`;
}

export function generateTravelWirelessUci(cfg: TravelRouterConfig): string {
  const preset = getTravelRouterPreset(cfg.presetId);
  const country = sanitizeUciValue(cfg.countryCode.trim().toUpperCase() || 'US');
  const htmode = cfg.apBand === '6g' ? 'HE160' : cfg.apBand === '5g' ? 'HE80' : 'HT20';
  const channel = sanitizeUciValue(cfg.apChannel || 'auto');
  const effectiveSecurity = cfg.apBand === '6g' ? 'sae' : cfg.wifiSecurity;
  const ieee80211w = effectiveSecurity === 'sae' ? '2' : effectiveSecurity === 'sae-mixed' ? '1' : '0';

  if (!preset.hasWifi && cfg.uplinkMode !== 'wwan-repeater') {
    return `# /etc/config/wireless — ${preset.name} has no onboard Wi-Fi radio.\n# Attach a USB Wi-Fi adapter (MT7612U/MT7921AU) and run \`wifi config\` to populate radios.\n`;
  }

  const lines: string[] = [
    '# /etc/config/wireless — OpenWrt Travel Router Private AP & Optional Repeater STA',
    '',
    "config wifi-device 'radio0'",
    "\toption type 'mac80211'",
    `\toption band '${cfg.apBand}'`,
    `\toption channel '${channel}'`,
    `\toption htmode '${htmode}'`,
    `\toption country '${country}'`,
    "\toption disabled '0'",
    '',
    "config wifi-iface 'travel_ap'",
    "\toption device 'radio0'",
    "\toption mode 'ap'",
    "\toption network 'lan'",
    `\toption ssid '${sanitizeUciValue(cfg.privateSsid)}'`,
    `\toption encryption '${effectiveSecurity}'`,
    `\toption key '${sanitizeUciValue(cfg.privatePassphrase)}'`,
    `\toption ieee80211w '${ieee80211w}'`,
    `\toption isolate '${cfg.isolateClients ? '1' : '0'}'`,
    "\toption disassoc_low_ack '1'",
  ];

  if (cfg.uplinkMode === 'wwan-repeater') {
    lines.push('');
    lines.push('# Hotel / Cafe Wi-Fi client uplink (managed automatically by travelmate if enabled)');
    lines.push("config wifi-iface 'trm_uplink'");
    lines.push("\toption device 'radio0'");
    lines.push("\toption mode 'sta'");
    lines.push("\toption network 'wwan'");
    lines.push(`\toption ssid '${sanitizeUciValue(cfg.upstreamSsid || 'HOTEL_WIFI_SSID')}'`);
    if (cfg.upstreamPassphrase.trim()) {
      lines.push("\toption encryption 'psk2'");
      lines.push(`\toption key '${sanitizeUciValue(cfg.upstreamPassphrase)}'`);
    } else {
      lines.push("\toption encryption 'none'");
    }
    if (cfg.macRandomize) {
      lines.push("\t# Set a randomized locally-administered MAC per hotel stay:");
      lines.push("\toption macaddr 'random'");
    }
    lines.push("\toption disabled '0'");
  }

  return `${lines.join('\n')}\n`;
}

export function generateTravelFirewallUci(cfg: TravelRouterConfig): string {
  const useWg = cfg.enableWireguard || cfg.uplinkMode === 'wireguard-only';
  const strictKillSwitch = useWg && (cfg.wgKillSwitch || cfg.uplinkMode === 'wireguard-only');

  const wanNetworks: string[] = ["\tlist network 'wan'", "\tlist network 'wan6'"];
  if (cfg.uplinkMode === 'wwan-repeater') wanNetworks.push("\tlist network 'wwan'");
  if (cfg.uplinkMode === 'usb-tether') wanNetworks.push("\tlist network 'tether'");

  const lines: string[] = [
    '# /etc/config/firewall — Hardened Travel Router Zones (fw4 / nftables)',
    '',
    "config defaults",
    "\toption input 'REJECT'",
    "\toption output 'ACCEPT'",
    "\toption forward 'REJECT'",
    "\toption synflood_protect '1'",
    '',
    "config zone 'lan'",
    "\toption name 'lan'",
    "\tlist network 'lan'",
    "\toption input 'ACCEPT'",
    "\toption output 'ACCEPT'",
    "\toption forward 'ACCEPT'",
    '',
    "config zone 'wan'",
    "\toption name 'wan'",
    ...wanNetworks,
    "\toption input 'REJECT'",
    "\toption output 'ACCEPT'",
    "\toption forward 'REJECT'",
    "\toption masq '1'",
    "\toption mtu_fix '1'",
  ];

  if (useWg) {
    lines.push('');
    lines.push("config zone 'vpn'");
    lines.push("\toption name 'vpn'");
    lines.push("\tlist network 'wg0'");
    lines.push("\toption input 'REJECT'");
    lines.push("\toption output 'ACCEPT'");
    lines.push("\toption forward 'REJECT'");
    lines.push("\toption masq '1'");
    lines.push("\toption mtu_fix '1'");
    lines.push('');
    lines.push("config forwarding 'lan_to_vpn'");
    lines.push("\toption src 'lan'");
    lines.push("\toption dest 'vpn'");
  }

  if (!strictKillSwitch) {
    lines.push('');
    lines.push("config forwarding 'lan_to_wan'");
    lines.push("\toption src 'lan'");
    lines.push("\toption dest 'wan'");
  } else {
    lines.push('');
    lines.push('# KILL-SWITCH ACTIVE: Direct lan -> wan forwarding is intentionally omitted.');
    lines.push('# If wg0 drops, LAN clients lose internet instead of leaking onto hotel Wi-Fi.');
  }

  lines.push('');
  lines.push('# Allow DHCP & ICMPv6/Ping sanity checks from untrusted hotel WAN');
  lines.push("config rule 'allow_dhcp_renew'");
  lines.push("\toption name 'Allow-DHCP-Renew'");
  lines.push("\toption src 'wan'");
  lines.push("\toption proto 'udp'");
  lines.push("\toption dest_port '68'");
  lines.push("\toption target 'ACCEPT'");
  lines.push("\toption family 'ipv4'");
  lines.push('');
  lines.push('# Force client DNS (UDP/TCP 53) to router dnsmasq to prevent hotel DNS hijacking');
  lines.push("config redirect 'intercept_dns'");
  lines.push("\toption name 'Intercept-LAN-DNS'");
  lines.push("\toption src 'lan'");
  lines.push("\toption src_dport '53'");
  lines.push("\toption proto 'tcp udp'");
  lines.push("\toption target 'DNAT'");
  lines.push(`\toption dest_ip '${sanitizeUciValue(cfg.lanSubnetPrefix.trim())}.1'`);

  return `${lines.join('\n')}\n`;
}

export function generateTravelDhcpUci(cfg: TravelRouterConfig): string {
  const dns = getDnsServers(cfg);
  const useDoh = Boolean(dns.dohUrl);
  const serverLines = useDoh
    ? ["\tlist server '127.0.0.1#5053'"]
    : dns.ips.map((ip) => `\tlist server '${sanitizeUciValue(ip)}'`);

  return [
    '# /etc/config/dhcp — DNS Leak Hardening & Travel LAN Leases',
    '',
    "config dnsmasq",
    "\toption domainneeded '1'",
    "\toption localise_queries '1'",
    "\toption rebind_protection '1'",
    "\toption rebind_localhost '1'",
    "\toption local '/lan/'",
    "\toption domain 'lan'",
    "\toption expandhosts '1'",
    "\toption authoritative '1'",
    "\toption readethers '1'",
    "\toption noresolv '1'",
    ...serverLines,
    "\toption leasefile '/tmp/dhcp.leases'",
    '',
    "config dhcp 'lan'",
    "\toption interface 'lan'",
    "\toption start '100'",
    "\toption limit '100'",
    "\toption leasetime '12h'",
    '',
    "config dhcp 'wan'",
    "\toption interface 'wan'",
    "\toption ignore '1'",
    '',
  ].join('\n');
}

export function generateTravelmateUci(cfg: TravelRouterConfig): string {
  return [
    '# /etc/config/travelmate — Automated Hotel/Cafe Wi-Fi Uplink Roaming',
    '',
    "config travelmate 'global'",
    `\toption trm_enabled '${cfg.enableTravelmate && cfg.uplinkMode === 'wwan-repeater' ? '1' : '0'}'`,
    "\toption trm_captive '1'",
    "\toption trm_proactive '1'",
    "\toption trm_autoadd '0'",
    "\toption trm_iface 'wwan'",
    "\toption trm_triggerdelay '5'",
    "\toption trm_debug '0'",
    '',
  ].join('\n');
}

export function generateTravelChecklist(cfg: TravelRouterConfig): TravelRouterChecklistStep[] {
  const preset = getTravelRouterPreset(cfg.presetId);
  const routerIp = `${cfg.lanSubnetPrefix.trim()}.1`;
  const useWg = cfg.enableWireguard || cfg.uplinkMode === 'wireguard-only';

  const steps: TravelRouterChecklistStep[] = [
    {
      id: 'flash-verify',
      title: '1. Flash Official OpenWrt Firmware & Set Root Password',
      detail: `Download the official image for ${preset.name} from OpenWrt Firmware Selector, flash it, connect over Ethernet, and immediately run passwd + disable password SSH once keys are added.`,
      command: 'ubus call system board && passwd',
    },
    {
      id: 'backup-config',
      title: '2. Back Up Stock /etc/config Before Applying',
      detail: 'Store a dated rollback tarball in /root so you can revert instantly if a radio name differs on your board.',
      command: 'tar -czf /root/openwrt-backup-pre-travel.tar.gz /etc/config',
    },
    {
      id: 'deploy-uci',
      title: '3. Apply Travel Router Script Over SSH',
      detail: `Copy the generated script to /tmp/setup_travel_router.sh on the router, review it, then execute. After reload, reconnect to ${routerIp}.`,
      command: 'scp setup_travel_router.sh root@192.168.1.1:/tmp/ && ssh root@192.168.1.1 "sh /tmp/setup_travel_router.sh"',
    },
  ];

  if (cfg.uplinkMode === 'wwan-repeater') {
    steps.push({
      id: 'captive-portal',
      title: '4. Clear Hotel Captive Portal First',
      detail: 'If WireGuard Kill-Switch is on, temporarily toggle wg0 off in LuCI while completing hotel Wi-Fi terms, then re-enable wg0.',
      command: 'logread -e travelmate | tail -n 20',
    });
  }

  if (cfg.uplinkMode === 'usb-tether') {
    steps.push({
      id: 'usb-tether',
      title: '4. Trust Phone USB Tethering Interface',
      detail: 'Enable USB Tethering on Android (RNDIS) or Personal Hotspot on iOS (ipheth) after plugging into the USB port.',
      command: 'ip -br link show usb0 && logread | grep -iE "rndis|ipheth|cdc_ether" | tail -n 10',
    });
  }

  if (useWg) {
    steps.push({
      id: 'verify-wg',
      title: '5. Verify WireGuard Handshake & Zero DNS Leaks',
      detail: 'Confirm latest handshake timestamp updates and outbound IP matches your VPN exit with no ISP DNS servers exposed.',
      command: `wg show wg0 && ip route show default && nslookup quad9.net ${routerIp}`,
    });
  }

  return steps;
}

export function generateTravelSetupScriptSh(cfg: TravelRouterConfig): string {
  const preset = getTravelRouterPreset(cfg.presetId);
  const useWg = cfg.enableWireguard || cfg.uplinkMode === 'wireguard-only';
  const dns = getDnsServers(cfg);
  const packages = new Set<string>(['curl', 'ca-bundle']);

  if (cfg.uplinkMode === 'wwan-repeater' && cfg.enableTravelmate) {
    packages.add('travelmate');
    packages.add('luci-app-travelmate');
  }
  if (cfg.uplinkMode === 'usb-tether') {
    packages.add('kmod-usb-net-rndis');
    packages.add('kmod-usb-net-cdc-ether');
    packages.add('kmod-usb-net-ipheth');
    packages.add('usbmuxd');
  }
  if (useWg) {
    packages.add('wireguard-tools');
    packages.add('luci-proto-wireguard');
  }
  if (dns.dohUrl) {
    packages.add('https-dns-proxy');
    packages.add('luci-app-https-dns-proxy');
  }

  const pkgList = Array.from(packages).join(' ');
  const routerIp = `${cfg.lanSubnetPrefix.trim()}.1`;

  const lines: string[] = [
    '#!/bin/sh',
    '# ==============================================================================',
    '# PlatyPi OS — OpenWrt Travel Router Setup Script',
    `# Preset: ${preset.name} | Uplink: ${cfg.uplinkMode}`,
    '# Review all placeholder keys & passphrases before executing on your router.',
    '# ==============================================================================',
    'set -eu',
    '',
    'BACKUP_DIR="/root/platypi-openwrt-backup-$(date +%Y%m%d-%H%M%S)"',
    'echo "[1/6] Backing up existing /etc/config to $BACKUP_DIR"',
    'mkdir -p "$BACKUP_DIR"',
    'cp -a /etc/config/. "$BACKUP_DIR/"',
    '',
    'echo "[2/6] Setting router hostname & time zone basics"',
    `uci set system.@system[0].hostname='${sanitizeUciValue(cfg.hostname)}'`,
    'uci commit system',
    '',
    'echo "[3/6] Installing required OpenWrt packages (requires temporary internet)"',
    `opkg update && opkg install ${pkgList} || echo "[WARN] Some packages skipped (offline or already installed)"`,
    '',
    'echo "[4/6] Writing hardened UCI network, wireless, firewall, and dhcp configs"',
    "cat <<'EOF' > /etc/config/network",
    generateTravelNetworkUci(cfg).trimEnd(),
    'EOF',
    '',
    "cat <<'EOF' > /etc/config/wireless",
    generateTravelWirelessUci(cfg).trimEnd(),
    'EOF',
    '',
    "cat <<'EOF' > /etc/config/firewall",
    generateTravelFirewallUci(cfg).trimEnd(),
    'EOF',
    '',
    "cat <<'EOF' > /etc/config/dhcp",
    generateTravelDhcpUci(cfg).trimEnd(),
    'EOF',
    '',
  ];

  if (cfg.uplinkMode === 'wwan-repeater') {
    lines.push("cat <<'EOF' > /etc/config/travelmate");
    lines.push(generateTravelmateUci(cfg).trimEnd());
    lines.push('EOF');
    lines.push('');
  }

  if (dns.dohUrl) {
    lines.push('echo "[5/6] Configuring DNS-over-HTTPS (https-dns-proxy)"');
    lines.push('uci -q delete https-dns-proxy.@https-dns-proxy[0] || true');
    lines.push('uci add https-dns-proxy https-dns-proxy >/dev/null');
    lines.push(`uci set https-dns-proxy.@https-dns-proxy[-1].resolver_url='${sanitizeUciValue(dns.dohUrl)}'`);
    lines.push("uci set https-dns-proxy.@https-dns-proxy[-1].listen_addr='127.0.0.1'");
    lines.push("uci set https-dns-proxy.@https-dns-proxy[-1].listen_port='5053'");
    lines.push('uci commit https-dns-proxy || true');
    lines.push('/etc/init.d/https-dns-proxy enable && /etc/init.d/https-dns-proxy restart || true');
    lines.push('');
  } else {
    lines.push('echo "[5/6] Skipping DoH proxy (direct DNS configured)"');
    lines.push('');
  }

  lines.push('echo "[6/6] Reloading OpenWrt services"');
  lines.push('/etc/init.d/system restart || true');
  lines.push('/etc/init.d/network restart');
  lines.push('/etc/init.d/firewall restart');
  lines.push('/etc/init.d/dnsmasq restart');
  lines.push('wifi reload || true');
  if (cfg.uplinkMode === 'wwan-repeater' && cfg.enableTravelmate) {
    lines.push('/etc/init.d/travelmate enable && /etc/init.d/travelmate restart || true');
  }
  lines.push('');
  lines.push('echo "=============================================================================="');
  lines.push(`echo "[OK] Travel Router ready at http://${routerIp} (SSID: ${sanitizeUciValue(cfg.privateSsid)})"`);
  if (useWg && cfg.wgKillSwitch) {
    lines.push('echo "[OK] WireGuard Kill-Switch is ENABLED (direct LAN->WAN blocked)"');
  }
  lines.push('echo "=============================================================================="');

  return `${lines.join('\n')}\n`;
}

export function generateTravelRouterAssets(cfg: TravelRouterConfig): TravelRouterGeneratedAssets {
  return {
    setupScriptSh: generateTravelSetupScriptSh(cfg),
    networkUci: generateTravelNetworkUci(cfg),
    wirelessUci: generateTravelWirelessUci(cfg),
    firewallUci: generateTravelFirewallUci(cfg),
    dhcpUci: generateTravelDhcpUci(cfg),
    travelmateUci: generateTravelmateUci(cfg),
    checklist: generateTravelChecklist(cfg),
  };
}
