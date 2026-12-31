/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Pi 5 OpenWrt & WiFi Pineapple Suite Engine
 * Generates custom OpenWrt hostapd, dnsmasq captive portal, Karma probe responder,
 * and iptables routing configurations for educational wireless infrastructure testing.
 */

import {
  buildWifiBandSweepPlan,
  type WifiBandId,
} from './continuousWifiLogic.ts';

export type PineappleMode = 'captive-portal' | 'evil-twin' | 'karma-probe' | 'hardened-ap';

export interface PineappleConfigOptions {
  mode: PineappleMode;
  interfaceName: string;
  upstreamInterface: string;
  ssid: string;
  channel: number;
  hwMode: 'g' | 'a' | 'ax6';
  ipSubnet: string;
  dhcpStart: number;
  dhcpEnd: number;
  dnsSpoofAll: boolean;
  captivePortalPort: number;
  karmaResponseRateMs: number;
  bssid: string;
  sweepBands: WifiBandId[];
  pscOnly6Ghz: boolean;
  includeDfs5Ghz: boolean;
}

export const DEFAULT_PINEAPPLE_CONFIG: PineappleConfigOptions = {
  mode: 'captive-portal',
  interfaceName: 'wlan0',
  upstreamInterface: 'eth0',
  ssid: 'PlatyPi-OpenWrt-Lab',
  channel: 36,
  hwMode: 'a',
  ipSubnet: '192.168.42',
  dhcpStart: 10,
  dhcpEnd: 150,
  dnsSpoofAll: true,
  captivePortalPort: 8080,
  karmaResponseRateMs: 50,
  bssid: '02:00:00:42:00:01',
  sweepBands: ['5ghz', '6ghz'],
  pscOnly6Ghz: true,
  includeDfs5Ghz: true,
};

export interface PineappleGeneratedAssets {
  hostapdConf: string;
  dnsmasqConf: string;
  networkUci: string;
  firewallRulesSh: string;
  karmaDaemonPy: string;
  bandSweepSh: string;
  setupScriptSh: string;
}

export function generateHostapdConf(cfg: PineappleConfigOptions): string {
  const is6Ghz = cfg.hwMode === 'ax6';
  const isHardened = cfg.mode === 'hardened-ap' || is6Ghz;
  const hostapdHwMode = is6Ghz ? 'a' : cfg.hwMode;
  return `# /etc/hostapd/hostapd.conf - PlatyPiOS OpenWrt / Pi 5 AP
interface=${cfg.interfaceName}
driver=nl80211
ssid=${cfg.ssid}
hw_mode=${hostapdHwMode}
channel=${cfg.channel}
bssid=${cfg.bssid}
macaddr_acl=0
auth_algs=1
ignore_broadcast_ssid=0

# ${is6Ghz ? '802.11ax 6 GHz (Wi-Fi 6E)' : cfg.hwMode === 'a' ? '802.11n/ac/ax 5 GHz' : '802.11n 2.4 GHz'} high throughput
${is6Ghz ? `ieee80211ax=1
op_class=131
he_6ghz_reg_pwr_type=0
he_oper_chwidth=1` : `ieee80211n=1
wmm_enabled=1
ht_capab=[HT40+][SHORT-GI-20][SHORT-GI-40]`}

${
  isHardened
    ? `# ${is6Ghz ? 'Mandatory WPA3-SAE (required by IEEE 802.11ax on 6 GHz)' : 'Hardened WPA2/WPA3 Personal Security'}
wpa=2
wpa_key_mgmt=${is6Ghz ? 'SAE' : 'WPA-PSK WPA-PSK-SHA256 SAE'}
rsn_pairwise=CCMP
wpa_passphrase=ChangeThisPlatyPiSecurePass123!
sae_require_mfp=1
ieee80211w=2`
    : `# Open Network / Rogue AP Mode (For authorized captive portal & client probe testing)
# No encryption configured - clients associate automatically`
}
`;
}

export function generateDnsmasqConf(cfg: PineappleConfigOptions): string {
  const routerIp = `${cfg.ipSubnet}.1`;
  const rangeStart = `${cfg.ipSubnet}.${cfg.dhcpStart}`;
  const rangeEnd = `${cfg.ipSubnet}.${cfg.dhcpEnd}`;

  return `# /etc/dnsmasq.d/platypi-pineapple.conf
# PlatyPi OpenWrt Captive Portal & DHCP Server
interface=${cfg.interfaceName}
bind-interfaces
dhcp-range=${rangeStart},${rangeEnd},255.255.255.0,12h
dhcp-option=3,${routerIp}
dhcp-option=6,${routerIp}

${
  cfg.dnsSpoofAll
    ? `# Wildcard Captive Portal DNS Redirection:
# Forces all domain queries (e.g., connectivitycheck.gstatic.com, captive.apple.com)
# to resolve to the Pi 5 local captive portal landing server.
address=/#/${routerIp}`
    : `# Standard Forwarding DNS with local domain override
server=1.1.1.1
server=8.8.8.8
address=/platypi.local/${routerIp}`
}

# Performance and lease logging
log-dhcp
log-queries
`;
}

export function generateNetworkUci(cfg: PineappleConfigOptions): string {
  const routerIp = `${cfg.ipSubnet}.1`;

  return `# /etc/config/network (OpenWrt UCI configuration)
config interface 'loopback'
\toption device 'lo'
\toption proto 'static'
\toption ipaddr '127.0.0.1'
\toption netmask '255.0.0.0'

config interface 'lan'
\toption device 'br-lan'
\toption proto 'static'
\toption ipaddr '${routerIp}'
\toption netmask '255.255.255.0'

config interface 'wan'
\toption device '${cfg.upstreamInterface}'
\toption proto 'dhcp'

config wifi-device 'radio0'
\toption type 'mac80211'
\toption band '${cfg.hwMode === 'ax6' ? '6g' : cfg.hwMode === 'a' ? '5g' : '2g'}'
\toption channel '${cfg.channel}'
\toption hwmode '11${cfg.hwMode === 'ax6' ? 'a' : cfg.hwMode}'
\toption path 'platform/axi/10011000.pcie/pci0000:00/0000:00:00.0/0000:01:00.0'
\toption htmode '${cfg.hwMode === 'ax6' ? 'HE160' : cfg.hwMode === 'a' ? 'VHT80' : 'HT20'}'

config wifi-iface 'default_radio0'
\toption device 'radio0'
\toption network 'lan'
\toption mode 'ap'
\toption ssid '${cfg.ssid}'
\toption encryption '${cfg.hwMode === 'ax6' ? 'sae' : cfg.mode === 'hardened-ap' ? 'sae-mixed' : 'none'}'
${cfg.hwMode === 'ax6' ? "\toption ieee80211w '2'\n" : ''}`;
}

export function generateFirewallRulesSh(cfg: PineappleConfigOptions): string {
  const routerIp = `${cfg.ipSubnet}.1`;

  return `#!/bin/bash
# PlatyPi Pi 5 OpenWrt / Pineapple Routing & NAT Rules
# Educational & Authorized Wireless Testing Only

set -e
echo "[+] Configuring iptables for interface ${cfg.interfaceName} -> ${cfg.upstreamInterface}"

# 1. Enable IPv4 Kernel Forwarding
echo 1 > /proc/sys/net/ipv4/ip_forward

# 2. Flush existing PlatyPi chains
iptables -F
iptables -t nat -F

# 3. Allow established traffic
iptables -A FORWARD -i ${cfg.upstreamInterface} -o ${cfg.interfaceName} -m state --state RELATED,ESTABLISHED -j ACCEPT
iptables -A FORWARD -i ${cfg.interfaceName} -o ${cfg.upstreamInterface} -j ACCEPT

# 4. Outbound NAT Masquerade
iptables -t nat -A POSTROUTING -o ${cfg.upstreamInterface} -j MASQUERADE

${
  cfg.mode === 'captive-portal'
    ? `# 5. Captive Portal Port 80 Interception
# Redirect HTTP requests to local portal server on port ${cfg.captivePortalPort}
iptables -t nat -A PREROUTING -i ${cfg.interfaceName} -p tcp --dport 80 -j DNAT --to-destination ${routerIp}:${cfg.captivePortalPort}
# Block raw port 443 to trigger OS captive portal detection fallback
iptables -A FORWARD -i ${cfg.interfaceName} -p tcp --dport 443 -j REJECT --reject-with tcp-reset`
    : `# Standard Forwarding (No Captive Portal Interception)`
}

echo "[+] PlatyPi wireless routing active. Gateway: ${routerIp}"
`;
}

export function generateKarmaDaemonPy(cfg: PineappleConfigOptions): string {
  return `#!/usr/bin/env python3
"""
PlatyPi Karma / PineAP Probe Response Daemon
Educational Wireless Audit Tool for Raspberry Pi 5
Monitors 802.11 Probe Requests from surrounding devices
and dynamically generates responsive beacons/probe responses.
"""

import sys
import time
from scapy.all import sniff, Dot11, Dot11ProbeReq, Dot11ProbeResp, Dot11Beacon, RadioTap, sendp

MONITOR_IFACE = "${cfg.interfaceName}"
BSSID = "${cfg.bssid}"
CHANNEL = ${cfg.channel}
RATE_LIMIT_MS = ${cfg.karmaResponseRateMs}

known_probes = set()

def handle_packet(pkt):
    if pkt.haslayer(Dot11ProbeReq):
        try:
            ssid = pkt.info.decode('utf-8', errors='ignore')
            client_mac = pkt.addr2
            if not ssid:
                return  # Broadcast probe
            
            key = (client_mac, ssid)
            if key not in known_probes:
                known_probes.add(key)
                print(f"[KARMA HIT] Probed SSID: '{ssid}' by Client: {client_mac}")
                send_probe_response(client_mac, ssid)
        except Exception as e:
            pass

def send_probe_response(client_mac, ssid):
    # Construct Scapy 802.11 probe response
    radio = RadioTap()
    dot11 = Dot11(
        type=0, subtype=5,  # Management, Probe Response
        addr1=client_mac,
        addr2=BSSID,
        addr3=BSSID
    )
    resp = radio / dot11 / Dot11ProbeResp(timestamp=int(time.time() * 1000000), beacon_interval=100, cap=0x2104)
    # Append SSID IE tag
    resp = resp / (b'\\x00' + bytes([len(ssid)]) + ssid.encode('utf-8'))
    sendp(resp, iface=MONITOR_IFACE, count=2, inter=RATE_LIMIT_MS / 1000.0, verbose=0)
    print(f"[KARMA RESP] Dispatched Probe Response for '{ssid}' to {client_mac}")

def main():
    print(f"[*] PlatyPi Karma Daemon running on {MONITOR_IFACE} (BSSID: {BSSID})")
    print(f"[*] Channel {CHANNEL} · Rate Limit: {RATE_LIMIT_MS}ms")
    print("[*] Press Ctrl+C to stop.")
    try:
        sniff(iface=MONITOR_IFACE, prn=handle_packet, store=0)
    except KeyboardInterrupt:
        print("\\n[!] Stopping PlatyPi Karma Daemon.")

if __name__ == '__main__':
    main()
`;
}

export function generateSetupScriptSh(cfg: PineappleConfigOptions): string {
  const routerIp = `${cfg.ipSubnet}.1`;

  return `#!/bin/bash
# ==============================================================================
# PlatyPi OpenWrt / WiFi Pineapple Deploy Script for Raspberry Pi 5
# Generated by CassoGotchi (Network Pentest & Infrastructure Specialist)
# ==============================================================================

set -e

echo "=== [1/5] Assigning static IP to ${cfg.interfaceName} ==="
ip link set ${cfg.interfaceName} down
ip addr flush dev ${cfg.interfaceName}
ip addr add ${routerIp}/24 dev ${cfg.interfaceName}
ip link set ${cfg.interfaceName} up

echo "=== [2/5] Deploying hostapd configuration ==="
cat << 'EOF' > /tmp/hostapd.conf
${generateHostapdConf(cfg)}
EOF

echo "=== [3/5] Deploying dnsmasq configuration ==="
cat << 'EOF' > /tmp/dnsmasq.conf
${generateDnsmasqConf(cfg)}
EOF

echo "=== [4/5] Applying NAT & firewall routing ==="
${generateFirewallRulesSh(cfg)}

echo "=== [5/5] Starting wireless services ==="
# Kill any competing daemons on this interface
killall hostapd dnsmasq 2>/dev/null || true

dnsmasq -C /tmp/dnsmasq.conf
hostapd /tmp/hostapd.conf -B

echo "=============================================================================="
echo "[SUCCESS] PlatyPi OpenWrt AP is broadcasting: '${cfg.ssid}' on ${cfg.interfaceName}!"
echo "Gateway: ${routerIp} | Upstream: ${cfg.upstreamInterface}"
echo "Captive Portal DNS Wildcard: ${cfg.dnsSpoofAll ? 'ENABLED' : 'DISABLED'}"
echo "=============================================================================="
`;
}

export function generateBandSweepScriptSh(cfg: PineappleConfigOptions): string {
  const plan = buildWifiBandSweepPlan(cfg.sweepBands, {
    pscOnly6Ghz: cfg.pscOnly6Ghz,
    includeDfs5Ghz: cfg.includeDfs5Ghz,
    interfaceName: cfg.interfaceName,
  });
  return `#!/bin/sh
# ==============================================================================
# PlatyPi OpenWrt Continuous Multi-Band Frequency Sweep (Read-Only)
# Active Bands: ${plan.label} (${plan.frequenciesMhz.length} frequencies · ~${plan.estimatedDwellSec}s dwell)
# 2.4 GHz: ${plan.bandBreakdown['2.4ghz']} ch | 5 GHz: ${plan.bandBreakdown['5ghz']} ch${cfg.includeDfs5Ghz ? ' (incl. DFS)' : ' (non-DFS)'} | 6 GHz: ${plan.bandBreakdown['6ghz']} ch${cfg.pscOnly6Ghz ? ' (PSC)' : ' (full 6E)'}
# ==============================================================================
set -eu

IFACE="\${1:-${cfg.interfaceName}}"
INTERVAL="\${2:-10}"
OUT_LOG="/tmp/platypi_band_sweep.log"

echo "[*] Starting continuous passive sweep on \$IFACE (${plan.label})"
echo "[*] Logging observations to \$OUT_LOG (Ctrl+C to stop)"

while true; do
  TS="\$(date -u +"%Y-%m-%dT%H:%M:%SZ")"
  echo "=== SWEEP \$TS [${plan.label}] ===" | tee -a "\$OUT_LOG"
  if command -v iw >/dev/null 2>&1; then
    iw dev "\$IFACE" scan freq ${plan.frequenciesMhz.join(' ')} 2>/dev/null \\
      | grep -E "^BSS|freq:|signal:|SSID:|primary channel:" \\
      | tee -a "\$OUT_LOG" || echo "[WARN] Interface \$IFACE rejected one or more band freqs (check regdom/6E support)"
  elif command -v iwinfo >/dev/null 2>&1; then
    iwinfo "\$IFACE" scan | tee -a "\$OUT_LOG"
  else
    echo "[ERROR] Neither iw nor iwinfo found. Install: opkg install iw-full" >&2
    exit 1
  fi
  sleep "\$INTERVAL"
done
`;
}

export function generateAllPineappleAssets(cfg: PineappleConfigOptions): PineappleGeneratedAssets {
  return {
    hostapdConf: generateHostapdConf(cfg),
    dnsmasqConf: generateDnsmasqConf(cfg),
    networkUci: generateNetworkUci(cfg),
    firewallRulesSh: generateFirewallRulesSh(cfg),
    karmaDaemonPy: generateKarmaDaemonPy(cfg),
    bandSweepSh: generateBandSweepScriptSh(cfg),
    setupScriptSh: generateSetupScriptSh(cfg),
  };
}
