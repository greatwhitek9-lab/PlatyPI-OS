/**
 * PlatyPi OS — Complete Bluetooth & BLE Tool Suite Engine
 *
 * Pure TypeScript catalog, safe command builders, open-source Ubertooth
 * alternative hardware comparison matrix, udev & cross-OS install generators,
 * BLE channel-to-frequency map (0-39), and BlueZ CLI output parsers.
 */

export type BleToolCategory =
  | 'kali-bluez'
  | 'ubertooth'
  | 'opensource-variants'
  | 'nrf-zephyr'
  | 'analysis-pcap'
  | 'security-audit';

export type BleInstallOs = 'kali-debian' | 'arch' | 'macos' | 'termux';

export interface BleToolEntry {
  id: string;
  name: string;
  binary: string;
  category: BleToolCategory;
  packageName: string;
  summary: string;
  defensiveUse: string;
  commandTemplate: string;
  hardwareHint: string;
  osSupport: Array<'Linux' | 'Kali' | 'macOS' | 'Windows' | 'Android'>;
  gotchiLead: 'Koalagotchi' | 'Platygotchi' | 'CassoGotchi' | 'Gatorgotchi';
  requiresRoot?: boolean;
  repoUrl?: string;
}

export interface BleHardwareVariant {
  id: string;
  name: string;
  usbId: string;
  chipset: string;
  bleVersion: string;
  classicBrEdr: boolean;
  advChannels: string;
  connectionFollow: boolean;
  spectrumAnalyzer: boolean;
  primaryTool: string;
  wiresharkDlt: string;
  approxTier: string;
  notes: string;
}

export interface BleCommandOptions {
  iface: string;
  advChannel: 37 | 38 | 39;
  targetMac: string;
  serialPort: string;
  pcapFile: string;
}

export interface ParsedBluezDevice {
  mac: string;
  name: string;
  source: 'hcitool' | 'bluetoothctl';
}

export const BLE_CATEGORY_META: Record<
  BleToolCategory | 'all',
  { label: string; shortLabel: string; description: string }
> = {
  all: {
    label: 'All BLE Tools',
    shortLabel: 'All',
    description: 'Complete Kali BlueZ, Ubertooth, open-source sniffer variants, nRF, and PCAP suite.',
  },
  'kali-bluez': {
    label: 'Kali Linux BlueZ',
    shortLabel: 'Kali BlueZ',
    description: 'Core Linux Bluetooth stack CLI tools shipped with Kali & Debian bluez packages.',
  },
  ubertooth: {
    label: 'Ubertooth Suite',
    shortLabel: 'Ubertooth',
    description: 'Great Scott Gadgets Ubertooth One (1D50:6002) passive BLE, BR/EDR, and spectrum tools.',
  },
  'opensource-variants': {
    label: 'Open-Source Variants',
    shortLabel: 'OSS Variants',
    description: 'Sniffle, BtleJack, whsniff, ice9-bluetooth-sniffer, Mirage, and wideband SDR alternatives.',
  },
  'nrf-zephyr': {
    label: 'Nordic nRF & Zephyr',
    shortLabel: 'nRF / Zephyr',
    description: 'nRF52840 / nRF51822 dongles, nRF Sniffer for BLE, and Zephyr HCI tooling.',
  },
  'analysis-pcap': {
    label: 'Capture & Wireshark',
    shortLabel: 'PCAP / Audit',
    description: 'Live btmon, tshark, Wireshark dissectors, Bleak, and Bettercap BLE recon.',
  },
  'security-audit': {
    label: 'Defensive Audit',
    shortLabel: 'Defense',
    description: 'Blue-Hydra tracking audit, legacy pairing risk review (crackle), and hardening checks.',
  },
};

export const BLE_TOOL_CATALOG: readonly BleToolEntry[] = [
  // --- Kali Linux BlueZ Suite ---
  {
    id: 'bluez-bluetoothctl',
    name: 'bluetoothctl',
    binary: 'bluetoothctl',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Interactive D-Bus controller for scanning, inspecting GATT attributes, and managing paired peripherals.',
    defensiveUse: 'Verify discoverability, inspect advertised UUIDs, and review trusted paired devices on your own host.',
    commandTemplate: 'bluetoothctl --timeout 10 scan on',
    hardwareHint: 'Any built-in or USB HCI adapter ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Koalagotchi',
  },
  {
    id: 'bluez-hcitool',
    name: 'hcitool',
    binary: 'hcitool',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Classic BlueZ HCI utility for low-energy scans, inquiry surveys, and controller info queries.',
    defensiveUse: 'Run passive LE scans (lescan --passive) to inventory nearby BLE beacons without active scan requests.',
    commandTemplate: 'sudo hcitool -i {iface} lescan --passive --duplicates',
    hardwareHint: 'USB or built-in Bluetooth HCI ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Koalagotchi',
    requiresRoot: true,
  },
  {
    id: 'bluez-hciconfig',
    name: 'hciconfig',
    binary: 'hciconfig',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Inspect and configure Bluetooth HCI interface state, flags, BD_ADDR, and class of device.',
    defensiveUse: 'Confirm your external USB adapter is UP RUNNING and disable page/inquiry scan when hardening.',
    commandTemplate: 'hciconfig -a {iface}',
    hardwareHint: 'Built-in or USB HCI ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Gatorgotchi',
  },
  {
    id: 'bluez-btmon',
    name: 'btmon',
    binary: 'btmon',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Real-time HCI monitor that logs kernel Bluetooth commands, events, ATT traffic, and btsnoop PCAPs.',
    defensiveUse: 'Record clean btsnoop traces from your own paired devices for Wireshark inspection.',
    commandTemplate: 'sudo btmon -i {iface} -w {pcap}',
    hardwareHint: 'Any Linux BlueZ adapter ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Koalagotchi',
    requiresRoot: true,
  },
  {
    id: 'bluez-gatttool',
    name: 'gatttool',
    binary: 'gatttool',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Low-level GATT client for enumerating primary services, handles, and characteristics on authorized targets.',
    defensiveUse: 'Audit which GATT characteristics on your own IoT device allow unauthenticated read access.',
    commandTemplate: 'gatttool -i {iface} -b {mac} --primary',
    hardwareHint: 'Linux BlueZ HCI ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Koalagotchi',
  },
  {
    id: 'bluez-btmgmt',
    name: 'btmgmt',
    binary: 'btmgmt',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Modern kernel Bluetooth management API tool supporting LE privacy, bondable flags, and PHY selection.',
    defensiveUse: 'Enable LE Privacy (random resolvable addresses) and disable legacy SSP/bondable modes.',
    commandTemplate: 'sudo btmgmt -i {iface} info',
    hardwareHint: 'Linux kernel >= 4.19 BlueZ ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Gatorgotchi',
    requiresRoot: true,
  },
  {
    id: 'bluez-sdptool',
    name: 'sdptool',
    binary: 'sdptool',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Service Discovery Protocol (SDP) browser for Classic Bluetooth profiles (A2DP, HFP, RFCOMM, HID).',
    defensiveUse: 'Check which legacy Classic BT profiles your headset or laptop exposes to nearby peers.',
    commandTemplate: 'sdptool browse {mac}',
    hardwareHint: 'Classic BR/EDR adapter ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Koalagotchi',
  },
  {
    id: 'bluez-l2ping',
    name: 'l2ping',
    binary: 'l2ping',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'L2CAP echo ping utility for link reachability and latency diagnostics on authorized devices.',
    defensiveUse: 'Verify antenna range and link stability for your own lab headphones or microcontroller.',
    commandTemplate: 'l2ping -i {iface} -c 4 {mac}',
    hardwareHint: 'Classic BT adapter ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'CassoGotchi',
  },
  {
    id: 'bluez-rfcomm',
    name: 'rfcomm',
    binary: 'rfcomm',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Manage serial-over-Bluetooth (SPP) RFCOMM bindings for telemetry links and dev boards.',
    defensiveUse: 'Inspect active serial port profile bindings and verify no unintended RFCOMM listeners remain open.',
    commandTemplate: 'rfcomm -a',
    hardwareHint: 'Classic BT SPP ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'CassoGotchi',
  },
  {
    id: 'bluez-hcidump',
    name: 'hcidump',
    binary: 'hcidump',
    category: 'kali-bluez',
    packageName: 'bluez-hcidump',
    summary: 'Legacy HCI packet dumper still useful for quick inline ATT/L2CAP frame checks alongside btmon.',
    defensiveUse: 'Cross-check raw HCI frames on older Kali/ARM kernels where btmon flags differ.',
    commandTemplate: 'sudo hcidump -i {iface} -X -t',
    hardwareHint: 'Any HCI adapter ({iface})',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Koalagotchi',
    requiresRoot: true,
  },
  {
    id: 'bluez-bluetoothd',
    name: 'bluetoothd',
    binary: 'bluetoothd',
    category: 'kali-bluez',
    packageName: 'bluez',
    summary: 'Core BlueZ system daemon controlling adapter power, GATT servers, and pairing policies.',
    defensiveUse: 'Inspect daemon version and active plugins without exposing experimental GATT endpoints.',
    commandTemplate: 'bluetoothd --version && systemctl status bluetooth --no-pager',
    hardwareHint: 'Host Linux BlueZ stack',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Gatorgotchi',
  },
  {
    id: 'bluez-blueman',
    name: 'blueman-manager',
    binary: 'blueman-manager',
    category: 'kali-bluez',
    packageName: 'blueman',
    summary: 'GTK Bluetooth manager for Kali desktop sessions with quick visibility, PAN, and audio profile toggles.',
    defensiveUse: 'Audit trusted device list and confirm adapter visibility is set to Hidden on desktop.',
    commandTemplate: 'blueman-manager &',
    hardwareHint: 'Desktop Wayland/X11 session',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Koalagotchi',
  },

  // --- Ubertooth Suite ---
  {
    id: 'uber-util',
    name: 'ubertooth-util',
    binary: 'ubertooth-util',
    category: 'ubertooth',
    packageName: 'ubertooth',
    summary: 'Hardware diagnostics, firmware/API version readout, serial number query, and soft USB reset.',
    defensiveUse: 'Verify Ubertooth One (1d50:6002) health and firmware revision before passive capture.',
    commandTemplate: 'ubertooth-util -v -s -p',
    hardwareHint: 'Ubertooth One (1d50:6002)',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/greatscottgadgets/ubertooth',
  },
  {
    id: 'uber-btle',
    name: 'ubertooth-btle',
    binary: 'ubertooth-btle',
    category: 'ubertooth',
    packageName: 'ubertooth',
    summary: 'Passive BLE advertising scanner & connection follower across Ch 37 (2402), 38 (2426), and 39 (2480 MHz).',
    defensiveUse: 'Capture BLE advertising & link-layer frames into DLT 256 PCAP for Wireshark protocol study.',
    commandTemplate: 'ubertooth-btle -A {channel} -f -q {pcap}',
    hardwareHint: 'Ubertooth One (1d50:6002)',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/greatscottgadgets/ubertooth',
  },
  {
    id: 'uber-rx',
    name: 'ubertooth-rx',
    binary: 'ubertooth-rx',
    category: 'ubertooth',
    packageName: 'ubertooth',
    summary: 'Classic Bluetooth BR/EDR Lower Address Part (LAP) & UAP passive discovery survey.',
    defensiveUse: 'Audit non-discoverable Classic Bluetooth devices active in your own lab RF environment.',
    commandTemplate: 'ubertooth-rx -t 20',
    hardwareHint: 'Ubertooth One (1d50:6002)',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/greatscottgadgets/ubertooth',
  },
  {
    id: 'uber-specan',
    name: 'ubertooth-specan',
    binary: 'ubertooth-specan',
    category: 'ubertooth',
    packageName: 'ubertooth',
    summary: 'Real-time 2.4 GHz ISM band spectrum analyzer outputting RSSI sweeps across 2400–2483 MHz.',
    defensiveUse: 'Locate Wi-Fi/BLE coexistence noise, crowded channels, and continuous RF interferers.',
    commandTemplate: 'ubertooth-specan -l 2400 -u 2483 -d /tmp/ubertooth_specan.dat',
    hardwareHint: 'Ubertooth One (1d50:6002)',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/greatscottgadgets/ubertooth',
  },
  {
    id: 'uber-dfu',
    name: 'ubertooth-dfu',
    binary: 'ubertooth-dfu',
    category: 'ubertooth',
    packageName: 'ubertooth',
    summary: 'USB DFU bootloader flasher for updating Ubertooth One bluetooth_rxtx firmware safely.',
    defensiveUse: 'Keep Ubertooth firmware aligned with your installed libbtbb/Wireshark dissector release.',
    commandTemplate: 'ubertooth-dfu -r && ubertooth-util -v',
    hardwareHint: 'Ubertooth One DFU (1d50:6003)',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/greatscottgadgets/ubertooth',
  },

  // --- Open-Source Ubertooth Variants & Sniffers ---
  {
    id: 'oss-sniffle',
    name: 'Sniffle (NCC Group)',
    binary: 'sniff_receiver.py',
    category: 'opensource-variants',
    packageName: 'sniffle',
    summary: 'Open-source BLE 5.0/5.1/5.2 sniffer for TI CC2640R2 / CC2652R / CC1352P with all-3-channel hopping.',
    defensiveUse: 'Capture BLE 5 extended advertising, 2M PHY, and Coded PHY packets from owned devices to PCAP.',
    commandTemplate: 'python3 sniff_receiver.py -s {serial} -c {channel} -o {pcap}',
    hardwareHint: 'TI LaunchPad CC2652R / CC1352P (0451:bef3)',
    osSupport: ['Linux', 'Kali', 'macOS', 'Windows'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/nccgroup/Sniffle',
  },
  {
    id: 'oss-btlejack',
    name: 'BtleJack',
    binary: 'btlejack',
    category: 'opensource-variants',
    packageName: 'btlejack',
    summary: 'Open-source multi-radio BLE auditing framework supporting BBC Micro:bit v1/v2 and nRF51/nRF52 boards.',
    defensiveUse: 'Passive advertising & link-layer inspection of your lab BLE peripherals using low-cost Micro:bit radios.',
    commandTemplate: 'btlejack -d {serial} -i',
    hardwareHint: 'BBC Micro:bit v1/v2 (0d28:0204) / nRF51822',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/virtualabs/btlejack',
  },
  {
    id: 'oss-whsniff',
    name: 'whsniff (TI CC2540 / CC2531)',
    binary: 'whsniff',
    category: 'opensource-variants',
    packageName: 'whsniff',
    summary: 'Lightweight open-source Linux CLI streamer for TI CC2540/CC2531 USB dongles piping directly into Wireshark.',
    defensiveUse: 'Stream low-cost 2.4 GHz BLE/802.15.4 captures straight to Wireshark with zero proprietary GUI.',
    commandTemplate: 'whsniff -c {channel} > {pcap}',
    hardwareHint: 'TI CC2540 / CC2531 USB Dongle (0451:16b3)',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/homewsn/whsniff',
  },
  {
    id: 'oss-ice9',
    name: 'ice9-bluetooth-sniffer',
    binary: 'ice9-bt',
    category: 'opensource-variants',
    packageName: 'ice9-bluetooth-sniffer',
    summary: 'Wideband SDR Bluetooth & BLE sniffer capturing all 40 BLE channels simultaneously with HackRF/BladeRF/USRP.',
    defensiveUse: 'Record simultaneous multi-channel BLE & Classic BT bursts without missing frequency-hopped packets.',
    commandTemplate: 'ice9-bt -l -c 2440 -w 20 -s hackrf -p {pcap}',
    hardwareHint: 'HackRF One (1d50:6089) / BladeRF / USRP',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/mikeryan/ice9-bluetooth-sniffer',
  },
  {
    id: 'oss-mirage',
    name: 'Mirage Framework',
    binary: 'mirage',
    category: 'opensource-variants',
    packageName: 'mirage',
    summary: 'Modular Python framework for BLE, Zigbee, and ESB lab analysis supporting HCI, Ubertooth, and nRF52840.',
    defensiveUse: 'Run structured read-only BLE peripheral info/GATT inventory modules inside isolated test labs.',
    commandTemplate: 'mirage ble_info INTERFACE={iface}',
    hardwareHint: 'HCI adapter, Ubertooth One, or nRF52840',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Koalagotchi',
    repoUrl: 'https://github.com/RCayre/mirage',
  },
  {
    id: 'oss-gr-bluetooth',
    name: 'gr-bluetooth / libbtbb',
    binary: 'btbb-check',
    category: 'opensource-variants',
    packageName: 'libbtbb',
    summary: 'Open-source Bluetooth baseband library backing Ubertooth, Wireshark BLE/BT dissectors, and GNU Radio.',
    defensiveUse: 'Decode raw captured Bluetooth baseband bursts and extract LAP/UAP headers offline.',
    commandTemplate: 'dpkg -l libbtbb1 || pkg-config --modversion libbtbb',
    hardwareHint: 'Shared decoder library for Ubertooth & SDRs',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://github.com/greatscottgadgets/libbtbb',
  },

  // --- Nordic nRF & Zephyr ---
  {
    id: 'nrf-sniffer',
    name: 'nRF Sniffer for BLE',
    binary: 'nrf_sniffer_ble.py',
    category: 'nrf-zephyr',
    packageName: 'nrf-sniffer-ble',
    summary: 'Official Nordic Wireshark extcap plugin for nRF52840 Dongle (PCA10059) covering BLE 4.2 & BLE 5.x PHYs.',
    defensiveUse: 'One of the most reliable affordable alternatives to Ubertooth One for live Wireshark BLE PCAPs.',
    commandTemplate: 'tshark -i {serial}-4.4 -w {pcap}',
    hardwareHint: 'Nordic nRF52840 Dongle (1915:521f)',
    osSupport: ['Linux', 'Kali', 'macOS', 'Windows'],
    gotchiLead: 'Platygotchi',
    repoUrl: 'https://www.nordicsemi.com/Products/Development-tools/nRF-Sniffer-for-Bluetooth-LE',
  },
  {
    id: 'nrf-util',
    name: 'nrfutil',
    binary: 'nrfutil',
    category: 'nrf-zephyr',
    packageName: 'nrfutil',
    summary: 'Nordic DFU & device inspection CLI for flashing nRF52840/nRF51822 sniffer firmware cleanly.',
    defensiveUse: 'Verify dongle bootloader state and flash signed Nordic sniffer or Zephyr HCI images.',
    commandTemplate: 'nrfutil device list',
    hardwareHint: 'Nordic nRF52840 / PCA10056 / Heltec T114',
    osSupport: ['Linux', 'Kali', 'macOS', 'Windows'],
    gotchiLead: 'CassoGotchi',
  },
  {
    id: 'nrf-esp32-ble',
    name: 'ESP32 / NimBLE Scanner',
    binary: 'esptool.py',
    category: 'nrf-zephyr',
    packageName: 'esptool',
    summary: 'Open-source ESP32 / ESP32-C3 / ESP32-S3 flashing & serial diagnostics for portable BLE sensor nodes.',
    defensiveUse: 'Flash read-only NimBLE passive advertisement loggers onto pocket-sized ESP32 boards.',
    commandTemplate: 'esptool.py --port {serial} chip_id',
    hardwareHint: 'ESP32-S3 / C3 USB-Serial (303a:1001)',
    osSupport: ['Linux', 'Kali', 'macOS', 'Windows'],
    gotchiLead: 'CassoGotchi',
  },

  // --- Analysis & PCAP ---
  {
    id: 'ana-tshark-ble',
    name: 'tshark (BLE Filters)',
    binary: 'tshark',
    category: 'analysis-pcap',
    packageName: 'tshark',
    summary: 'CLI Wireshark engine with native btle, btatt, btcommon, and bthci_cmd dissectors.',
    defensiveUse: 'Filter advertising packets, ATT writes, and connection parameters from saved PCAP or live btmon.',
    commandTemplate: 'tshark -r {pcap} -Y "btle.advertising_header.pdu_type == 0x00 || btatt"',
    hardwareHint: 'Works on PCAP/btsnoop from any sniffer',
    osSupport: ['Linux', 'Kali', 'macOS', 'Windows'],
    gotchiLead: 'Koalagotchi',
  },
  {
    id: 'ana-bleak',
    name: 'Bleak (Python Async BLE)',
    binary: 'python3',
    category: 'analysis-pcap',
    packageName: 'python3-bleak',
    summary: 'Cross-platform Python asyncio library for scanning advertisements and reading authorized GATT schemas.',
    defensiveUse: 'Build repeatable automated regression audits of your own BLE firmware services.',
    commandTemplate: `python3 -c "import asyncio, bleak; print(asyncio.run(bleak.BleakScanner.discover(timeout=5.0)))"`,
    hardwareHint: 'Host OS Bluetooth stack (BlueZ/CoreBT/WinRT)',
    osSupport: ['Linux', 'Kali', 'macOS', 'Windows'],
    gotchiLead: 'Koalagotchi',
    repoUrl: 'https://github.com/hbldh/bleak',
  },
  {
    id: 'ana-bettercap-ble',
    name: 'bettercap (BLE Recon)',
    binary: 'bettercap',
    category: 'analysis-pcap',
    packageName: 'bettercap',
    summary: 'Interactive recon console with passive ble.recon module showing live MAC, vendor, RSSI, and GATT traits.',
    defensiveUse: 'Run a fast read-only local BLE inventory sweep on your authorized network perimeter.',
    commandTemplate: 'sudo bettercap -iface {iface} -eval "ble.recon on; sleep 8; ble.show; quit"',
    hardwareHint: 'Built-in or USB HCI ({iface})',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Koalagotchi',
    requiresRoot: true,
    repoUrl: 'https://github.com/bettercap/bettercap',
  },

  // --- Defensive Audit ---
  {
    id: 'sec-blue-hydra',
    name: 'blue_hydra',
    binary: 'blue_hydra',
    category: 'security-audit',
    packageName: 'blue_hydra',
    summary: 'Persistent Bluetooth device discovery daemon correlating Classic BT + BLE across BlueZ and Ubertooth.',
    defensiveUse: 'Detect persistent unknown trackers or rogue peripherals appearing repeatedly near your home/lab.',
    commandTemplate: 'sudo blue_hydra --no-db --pulse',
    hardwareHint: 'BlueZ HCI + optional Ubertooth One',
    osSupport: ['Linux', 'Kali'],
    gotchiLead: 'Gatorgotchi',
    requiresRoot: true,
    repoUrl: 'https://github.com/ZeroChaos-/blue_hydra',
  },
  {
    id: 'sec-crackle',
    name: 'crackle (Audit Check)',
    binary: 'crackle',
    category: 'security-audit',
    packageName: 'crackle',
    summary: 'Offline audit tool demonstrating why BLE Legacy Pairing (Just Works / 6-digit PIN) must be upgraded to LESC.',
    defensiveUse: 'Verify your own BLE hardware rejects legacy TK pairing and enforces LE Secure Connections (ECDH).',
    commandTemplate: 'crackle -i {pcap}',
    hardwareHint: 'Offline PCAP analysis (DLT 256)',
    osSupport: ['Linux', 'Kali', 'macOS'],
    gotchiLead: 'Gatorgotchi',
    repoUrl: 'https://github.com/mikeryan/crackle',
  },
];

export const BLE_HARDWARE_VARIANTS: readonly BleHardwareVariant[] = [
  {
    id: 'ubertooth-one',
    name: 'Ubertooth One',
    usbId: '1d50:6002',
    chipset: 'TI CC2400 + LPC175x',
    bleVersion: 'BLE 4.0–4.2 (1M PHY)',
    classicBrEdr: true,
    advChannels: '1 ch at a time (37/38/39)',
    connectionFollow: true,
    spectrumAnalyzer: true,
    primaryTool: 'ubertooth-btle / -rx / -specan',
    wiresharkDlt: 'DLT 256 (BLE) / 255 (BT)',
    approxTier: '$$ (~$120)',
    notes: 'Reference open hardware with Classic BT LAP discovery + real 2.4 GHz specan.',
  },
  {
    id: 'nrf52840-dongle',
    name: 'Nordic nRF52840 Dongle',
    usbId: '1915:521f',
    chipset: 'Nordic nRF52840',
    bleVersion: 'BLE 5.0–5.3 (1M/2M/Coded)',
    classicBrEdr: false,
    advChannels: 'Sequential hop (37/38/39)',
    connectionFollow: true,
    spectrumAnalyzer: false,
    primaryTool: 'nRF Sniffer extcap / Wireshark',
    wiresharkDlt: 'DLT 272 (nRF BLE)',
    approxTier: '$ (~$10)',
    notes: 'Best value dedicated BLE 5.x sniffer with native Wireshark extcap support.',
  },
  {
    id: 'ti-sniffle',
    name: 'TI LaunchPad (Sniffle)',
    usbId: '0451:bef3',
    chipset: 'TI CC2652R / CC1352P',
    bleVersion: 'BLE 5.0–5.2 (Ext Adv/2M)',
    classicBrEdr: false,
    advChannels: 'Smart 3-ch adv capture',
    connectionFollow: true,
    spectrumAnalyzer: false,
    primaryTool: 'sniff_receiver.py (NCC)',
    wiresharkDlt: 'DLT 256 / 251 (BLE LL)',
    approxTier: '$$ (~$40–$55)',
    notes: 'Open-source Python firmware; handles BLE 5 extended advertising & CSA#2 reliably.',
  },
  {
    id: 'microbit-btlejack',
    name: 'Micro:bit v1/v2 (BtleJack)',
    usbId: '0d28:0204',
    chipset: 'nRF51822 / nRF52833',
    bleVersion: 'BLE 4.0–4.2',
    classicBrEdr: false,
    advChannels: 'Multi-board parallel 3-ch',
    connectionFollow: true,
    spectrumAnalyzer: false,
    primaryTool: 'btlejack',
    wiresharkDlt: 'DLT 256 (BLE LL)',
    approxTier: '$ (~$18 each)',
    notes: 'Pair 3 Micro:bits together to sniff all 3 advertising channels simultaneously.',
  },
  {
    id: 'ti-cc2540',
    name: 'TI CC2540 USB Dongle',
    usbId: '0451:16b3',
    chipset: 'TI CC2540',
    bleVersion: 'BLE 4.0–4.2',
    classicBrEdr: false,
    advChannels: '1 ch at a time (37/38/39)',
    connectionFollow: true,
    spectrumAnalyzer: false,
    primaryTool: 'whsniff → Wireshark',
    wiresharkDlt: 'DLT 256 / 195',
    approxTier: '$ (~$12)',
    notes: 'Classic ultra-cheap dongle revived on Linux via open-source whsniff.',
  },
  {
    id: 'hackrf-ice9',
    name: 'HackRF One (ice9-bt)',
    usbId: '1d50:6089',
    chipset: 'MAX2837 + LPC4320 SDR',
    bleVersion: 'BLE 4.x–5.x (All 40 ch)',
    classicBrEdr: true,
    advChannels: 'Simultaneous wideband (20 MHz)',
    connectionFollow: true,
    spectrumAnalyzer: true,
    primaryTool: 'ice9-bluetooth-sniffer',
    wiresharkDlt: 'DLT 256 (BLE LL)',
    approxTier: '$$$ (~$300)',
    notes: 'Captures huge 20 MHz swaths at once; misses far fewer channel-hopped frames.',
  },
  {
    id: 'esp32-s3',
    name: 'ESP32-S3 / C3 Node',
    usbId: '303a:1001',
    chipset: 'Espressif ESP32-S3 / C3',
    bleVersion: 'BLE 5.0 (Host HCI/NimBLE)',
    classicBrEdr: false,
    advChannels: 'Stack-level adv scan',
    connectionFollow: false,
    spectrumAnalyzer: false,
    primaryTool: 'NimBLE / Marauder / Bleak',
    wiresharkDlt: 'Serial CSV / JSON',
    approxTier: '$ (~$8–$15)',
    notes: 'Battery-powered pocket companion for continuous passive BLE beacon logging.',
  },
];

export const BLE_SNIFFER_UDEV_RULES = `# PlatyPi OS — Unified BLE & Sniffer Non-Root USB udev Rules
# Save to /etc/udev/rules.d/99-platypi-ble-sniffers.rules then run:
#   sudo udevadm control --reload-rules && sudo udevadm trigger

# Great Scott Gadgets Ubertooth One (Runtime + DFU)
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6002", MODE="0666", GROUP="plugdev", SYMLINK+="ubertooth%n"
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6003", MODE="0666", GROUP="plugdev"

# Nordic Semiconductor nRF52840 / nRF51 Dongle (nRF Sniffer)
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="1915", ATTRS{idProduct}=="521f", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="tty", ATTRS{idVendor}=="1915", ATTRS{idProduct}=="521f", MODE="0666", GROUP="dialout"

# Texas Instruments CC2540 / CC2531 (whsniff) & LaunchPad CC2652R/CC1352P (Sniffle)
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="0451", ATTRS{idProduct}=="16b3", MODE="0666", GROUP="plugdev"
SUBSYSTEM=="tty", ATTRS{idVendor}=="0451", ATTRS{idProduct}=="bef3", MODE="0666", GROUP="dialout"

# BBC Micro:bit v1/v2 (BtleJack)
SUBSYSTEM=="tty", ATTRS{idVendor}=="0d28", ATTRS{idProduct}=="0204", MODE="0666", GROUP="dialout"

# Great Scott Gadgets HackRF One (ice9-bluetooth-sniffer)
ACTION=="add", SUBSYSTEM=="usb", ATTRS{idVendor}=="1d50", ATTRS{idProduct}=="6089", MODE="0666", GROUP="plugdev"

# Espressif ESP32-S3 / C3 USB-JTAG/Serial
SUBSYSTEM=="tty", ATTRS{idVendor}=="303a", ATTRS{idProduct}=="1001", MODE="0666", GROUP="dialout"
`;

export function bleChannelToFrequencyMhz(channel: number): number | null {
  if (!Number.isInteger(channel) || channel < 0 || channel > 39) return null;
  if (channel === 37) return 2402;
  if (channel === 38) return 2426;
  if (channel === 39) return 2480;
  if (channel <= 10) return 2404 + channel * 2;
  return 2428 + (channel - 11) * 2;
}

export function getBleChannelPlan(): Array<{
  channel: number;
  frequencyMhz: number;
  role: 'Advertising' | 'Data';
  wifiOverlapNote: string;
}> {
  const rows: Array<{
    channel: number;
    frequencyMhz: number;
    role: 'Advertising' | 'Data';
    wifiOverlapNote: string;
  }> = [];
  for (let ch = 0; ch <= 39; ch += 1) {
    const freq = bleChannelToFrequencyMhz(ch) ?? 2402;
    const role: 'Advertising' | 'Data' = ch >= 37 ? 'Advertising' : 'Data';
    let wifiOverlapNote = 'Low overlap';
    if (freq >= 2402 && freq <= 2422) wifiOverlapNote = 'Between / edge of Wi-Fi Ch 1';
    else if (freq >= 2426 && freq <= 2448) wifiOverlapNote = 'Near Wi-Fi Ch 6';
    else if (freq >= 2452 && freq <= 2472) wifiOverlapNote = 'Near Wi-Fi Ch 11';
    else if (freq === 2480) wifiOverlapNote = 'Above Wi-Fi Ch 11 (cleanest adv)';
    rows.push({ channel: ch, frequencyMhz: freq, role, wifiOverlapNote });
  }
  return rows;
}

function sanitizeShellToken(raw: string, fallback: string): string {
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._:/-]/g, '');
  return cleaned || fallback;
}

function sanitizeMac(raw: string): string {
  const cleaned = raw.trim().toUpperCase();
  if (/^([0-9A-F]{2}:){5}[0-9A-F]{2}$/.test(cleaned)) return cleaned;
  return 'AA:BB:CC:DD:EE:FF';
}

export function buildBleCommand(tool: BleToolEntry, opts: BleCommandOptions): string {
  const iface = sanitizeShellToken(opts.iface, 'hci0');
  const serial = sanitizeShellToken(opts.serialPort, '/dev/ttyACM0');
  const pcap = sanitizeShellToken(opts.pcapFile, 'ble_capture.pcap');
  const mac = sanitizeMac(opts.targetMac);
  const channel = opts.advChannel === 38 || opts.advChannel === 39 ? opts.advChannel : 37;

  return tool.commandTemplate
    .replaceAll('{iface}', iface)
    .replaceAll('{serial}', serial)
    .replaceAll('{pcap}', pcap)
    .replaceAll('{mac}', mac)
    .replaceAll('{channel}', String(channel));
}

export function filterBleTools(
  category: BleToolCategory | 'all',
  query: string
): BleToolEntry[] {
  const q = query.trim().toLowerCase();
  return BLE_TOOL_CATALOG.filter((tool) => {
    if (category !== 'all' && tool.category !== category) return false;
    if (!q) return true;
    return (
      tool.name.toLowerCase().includes(q) ||
      tool.binary.toLowerCase().includes(q) ||
      tool.summary.toLowerCase().includes(q) ||
      tool.hardwareHint.toLowerCase().includes(q) ||
      tool.packageName.toLowerCase().includes(q)
    );
  });
}

export function buildBleInstallScript(os: BleInstallOs): string {
  if (os === 'arch') {
    return `#!/usr/bin/env bash
set -euo pipefail
# PlatyPi OS — Complete BLE & Ubertooth Suite Installer (Arch / BlackArch)
sudo pacman -Sy --needed bluez bluez-utils wireshark-cli python-pipx hackrf
pipx install btlejack || true
pipx install bleak || true
pipx install esptool || true
echo "[OK] Arch BLE base tools installed. For Ubertooth/Sniffle build from AUR (ubertooth, libbtbb, sniffle-git)."
`;
  }
  if (os === 'macos') {
    return `#!/usr/bin/env bash
set -euo pipefail
# PlatyPi OS — Complete BLE & Ubertooth Suite Installer (macOS Homebrew)
brew install wireshark libbtbb ubertooth hackrf python3
python3 -m pip install --user bleak btlejack esptool
echo "[OK] macOS BLE sniffer toolkit installed. Open Wireshark to enable nRF Sniffer / Ubertooth extcap."
`;
  }
  if (os === 'termux') {
    return `#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
# PlatyPi OS — Android Termux Companion BLE Installer
pkg update -y && pkg install -y python git usbutils termux-api
pip install --upgrade esptool bleak
echo "[OK] Termux BLE toolkit ready. Use 'termux-usb' + PlatyPi Android OTG bridge for Ubertooth/nRF52840."
`;
  }
  return `#!/usr/bin/env bash
set -euo pipefail
# PlatyPi OS — Complete BLE & Open-Source Sniffer Suite Installer (Kali / Debian / Pi OS)
sudo apt update
sudo apt install -y \\
  bluez bluez-tools bluez-hcidump blueman \\
  ubertooth libbtbb1 wireshark tshark bettercap \\
  python3-pip python3-venv pipx git cmake pkg-config libusb-1.0-0-dev

# Open-source Python BLE frameworks & sniffer tools
pipx install btlejack || true
pipx install bleak || true
pipx install esptool || true
pipx install mirage || true

echo "[*] Installing optional source repos to ~/ble-tools (Sniffle, whsniff, ice9-bt)..."
mkdir -p "$HOME/ble-tools"
[ -d "$HOME/ble-tools/Sniffle" ] || git clone --depth 1 https://github.com/nccgroup/Sniffle.git "$HOME/ble-tools/Sniffle" || true
[ -d "$HOME/ble-tools/whsniff" ] || git clone --depth 1 https://github.com/homewsn/whsniff.git "$HOME/ble-tools/whsniff" || true

echo "[OK] PlatyPi BLE Suite ready. Apply 99-platypi-ble-sniffers.rules for non-root USB sniffer access."
`;
}

export function parseBluezScanOutput(raw: string): ParsedBluezDevice[] {
  const seen = new Map<string, ParsedBluezDevice>();
  const lines = raw.split(/\r?\n/);

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    // Match: Device AA:BB:CC:DD:EE:FF Name Here  (bluetoothctl)
    const btctlMatch = /^Device\s+([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5})\s+(.*)$/.exec(trimmed);
    if (btctlMatch) {
      const mac = btctlMatch[1].toUpperCase();
      const name = btctlMatch[2].trim() || '(unknown)';
      seen.set(mac, { mac, name, source: 'bluetoothctl' });
      continue;
    }

    // Match: AA:BB:CC:DD:EE:FF Device Name  (hcitool lescan)
    const hciMatch = /^([0-9A-Fa-f]{2}(?::[0-9A-Fa-f]{2}){5})\s+(.*)$/.exec(trimmed);
    if (hciMatch) {
      const mac = hciMatch[1].toUpperCase();
      const name = hciMatch[2].trim() || '(unknown)';
      const existing = seen.get(mac);
      if (!existing || existing.name === '(unknown)') {
        seen.set(mac, { mac, name, source: 'hcitool' });
      }
    }
  }

  return Array.from(seen.values());
}
