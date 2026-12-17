/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 * 
 * Pi 5 OpenWrt & WiFi Pineapple Suite Engine
 * Generates custom OpenWrt hostapd, dnsmasq captive portal, Karma probe responder,
 * and iptables routing configurations for educational wireless infrastructure testing.
 */

export type PineappleMode = 'captive-portal' | 'evil-twin' | 'karma-probe' | 'hardened-ap';

export interface PineappleConfigOptions {
  mode: PineappleMode;
  interfaceName: string;
  upstreamInterface: string;
  ssid: string;
  channel: number;
  hwMode: 'g' | 'a';
  ipSubnet: string;
  dhcpStart: number;
  dhcpEnd: number;
  dnsSpoofAll: boolean;
  captivePortalPort: number;
  karmaResponseRateMs: number;
  bssid: string;
}

export const DEFAULT_PINEAPPLE_CONFIG: PineappleConfigOptions = {
  mode: 'captive-portal',
  interfaceName: 'wlan0',
  upstreamInterface: 'eth0',
  ssid: 'PlatyPi-OpenWrt-Lab',
  channel: 6,
  hwMode: 'g',
  ipSubnet: '192.168.42',
  dhcpStart: 10,
  dhcpEnd: 150,
  dnsSpoofAll: true,
  captivePortalPort: 8080,
  karmaResponseRateMs: 50,
  bssid: '02:00:00:42:00:01',
};

export interface PineappleGeneratedAssets {
  hostapdConf: string;
  dnsmasqConf: string;
  networkUci: string;
  firewallRulesSh: string;
  karmaDaemonPy: string;
  setupScriptSh: string;
}

export function generateHostapdConf(cfg: PineappleConfigOptions): string {
  const isHardened = cfg.mode === 'hardened-ap';
  return `# /etc/hostapd/hostapd.conf - PlatyPiOS OpenWrt / Pi 5 AP
interface=${cfg.interfaceName}
driver=nl80211
ssid=${cfg.ssid}
hw_mode=${cfg.hwMode}
channel=${cfg.channel}
bssid=${cfg.bssid}
macaddr_acl=0
auth_algs=1
ignore_broadcast_ssid=0

# 802.11n high throughput
ieee80211n=1
wmm_enabled=1
ht_capab=[HT40+][SHORT-GI-20][SHORT-GI-40]

${
  isHardened
    ? `# Hardened WPA2/WPA3 Personal Security
wpa=2
wpa_key_mgmt=WPA-PSK WPA-PSK-SHA256 SAE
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
\toption channel '${cfg.channel}'
\toption hwmode '11${cfg.hwMode}'
\toption path 'platform/axi/10011000.pcie/pci0000:00/0000:00:00.0/0000:01:00.0'
\toption htmode 'HT20'

config wifi-iface 'default_radio0'
\toption device 'radio0'
\toption network 'lan'
\toption mode 'ap'
\toption ssid '${cfg.ssid}'
\toption encryption '${cfg.mode === 'hardened-ap' ? 'psk2' : 'none'}'
`;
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

export function generateAllPineappleAssets(cfg: PineappleConfigOptions): PineappleGeneratedAssets {
  return {
    hostapdConf: generateHostapdConf(cfg),
    dnsmasqConf: generateDnsmasqConf(cfg),
    networkUci: generateNetworkUci(cfg),
    firewallRulesSh: generateFirewallRulesSh(cfg),
    karmaDaemonPy: generateKarmaDaemonPy(cfg),
    setupScriptSh: generateSetupScriptSh(cfg),
  };
}
