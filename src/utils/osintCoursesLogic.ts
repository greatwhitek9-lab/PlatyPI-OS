import type { TargetOsDistro } from './osintEngineLogic';

export type CertTrackId =
  | 'security-plus'
  | 'network-plus'
  | 'cysa-plus'
  | 'giac-gosi'
  | 'pentest-plus';

export interface CertDomainSpec {
  code: string;
  title: string;
  weightPct: number;
}

export interface CourseReferenceRow {
  col1: string;
  col2: string;
  col3: string;
}

export interface CourseReferenceTable {
  title: string;
  headers: [string, string, string];
  rows: CourseReferenceRow[];
}

export interface OsintCourseModule {
  id: string;
  domainCode: string;
  title: string;
  estimatedMinutes: number;
  summary: string;
  objectives: string[];
  sections: Array<{
    heading: string;
    body: string[];
  }>;
  referenceTable?: CourseReferenceTable;
  cliLab: {
    title: string;
    bashCommand: string;
    macosCommand: string;
    powershellCommand: string;
    expectedObservation: string;
  };
  examTrapWarning: string;
  masteryChecklist: string[];
}

export interface OsintCertificationCourse {
  id: CertTrackId;
  provider: string;
  examCode: string;
  title: string;
  shortTitle: string;
  targetRole: string;
  passingScore: string;
  questionCount: string;
  durationMinutes: number;
  renewalCycle: string;
  overview: string;
  domains: CertDomainSpec[];
  modules: OsintCourseModule[];
}

export interface OsintInfoBlogPost {
  id: string;
  category:
    | 'Passive Recon'
    | 'Infrastructure & DNS'
    | 'Metadata & OPSEC'
    | 'Exam Strategy'
    | 'Wireless & RF';
  title: string;
  subtitle: string;
  readMinutes: number;
  certAlignment: string;
  tldr: string;
  sections: Array<{
    heading: string;
    paragraphs: string[];
    commandSnippet?: string;
    keyTakeaway: string;
  }>;
}

export interface CertPracticeQuestion {
  id: string;
  trackId: CertTrackId;
  domainCode: string;
  questionType: 'multiple-choice' | 'pbq-scenario';
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  rationale: string;
  examTip: string;
}

export interface Ipv4CidrCalculation {
  ok: true;
  input: string;
  ip: string;
  cidrPrefix: number;
  subnetMask: string;
  wildcardMask: string;
  networkAddress: string;
  broadcastAddress: string;
  firstUsableHost: string;
  lastUsableHost: string;
  totalAddresses: number;
  usableHosts: number;
  addressClassNote: string;
  isPrivate: boolean;
}

export interface Ipv4CidrError {
  ok: false;
  error: string;
}

export const OSINT_CERTIFICATION_COURSES: OsintCertificationCourse[] = [
  {
    id: 'security-plus',
    provider: 'CompTIA',
    examCode: 'SY0-701',
    title: 'CompTIA Security+ (SY0-701) Complete Operator Track',
    shortTitle: 'Security+ SY0-701',
    targetRole: 'SOC Analyst / Systems Security Administrator / Field Operator',
    passingScore: '750 / 900 (approx. 83%)',
    questionCount: 'Max 90 questions (MC + PBQs)',
    durationMinutes: 90,
    renewalCycle: '3 years (50 CEUs)',
    overview:
      'Covers the complete 5-domain SY0-701 blueprint: zero-trust architecture, cryptography & PKI, threat & vulnerability analysis, identity and access management, incident response (PICERL), and security governance.',
    domains: [
      { code: '1.0', title: 'General Security Concepts (CIA, Zero Trust, Crypto)', weightPct: 12 },
      { code: '2.0', title: 'Threats, Vulnerabilities & Mitigations', weightPct: 22 },
      { code: '3.0', title: 'Security Architecture (Cloud, Hybrid, Resiliency)', weightPct: 18 },
      { code: '4.0', title: 'Security Operations (Monitoring, IAM, IR)', weightPct: 28 },
      { code: '5.0', title: 'Security Program Management & Oversight', weightPct: 20 },
    ],
    modules: [
      {
        id: 'sec-crypto-pki',
        domainCode: '1.0',
        title: 'Module 01 · Cryptography, PKI, Hashing & Zero Trust Architecture',
        estimatedMinutes: 18,
        summary:
          'Master symmetric vs. asymmetric encryption, AEAD modes (AES-GCM), TLS 1.3 forward secrecy, X.509 certificate chains, OCSP stapling, and Zero Trust control/data plane separation.',
        objectives: [
          'Distinguish Confidentiality (Encryption), Integrity (SHA-256 / HMAC), Authentication (Digital Signatures), and Non-repudiation.',
          'Compare AES-GCM / ChaCha20-Poly1305 against RSA / ECDHE / Ed25519 key sizes and performance tradeoffs.',
          'Diagnose X.509 validation failures using CRL, OCSP, and OCSP Stapling.',
          'Explain Zero Trust Policy Decision Point (PDP / Policy Engine) vs. Policy Enforcement Point (PEP).',
        ],
        sections: [
          {
            heading: 'Cryptographic Primitives Tested on SY0-701',
            body: [
              'Symmetric ciphers share one secret key and scale cleanly for bulk data encryption: AES-128/256 (GCM mode supplies both confidentiality and integrity via GMAC) and ChaCha20-Poly1305. Asymmetric ciphers (RSA-2048/4096, ECDSA, ECDH) use mathematically linked public/private key pairs: encrypt with the recipient public key to guarantee confidentiality; sign with the sender private key to provide integrity and non-repudiation.',
              'Hashing is strictly one-way (SHA-256, SHA-3). Remember: plain hashes do NOT stop rainbow tables on short secrets—password storage requires slow Key Derivation Functions (Argon2id, bcrypt, PBKDF2) with per-user random salts.',
              'In TLS 1.3, static RSA key exchange was removed in favor of Ephemeral Diffie-Hellman (ECDHE), enforcing Perfect Forward Secrecy (PFS): even if the server private key leaks years later, captured TLS sessions cannot be decrypted.',
            ],
          },
          {
            heading: 'Zero Trust Control Plane vs. Data Plane',
            body: [
              'NIST SP 800-207 divides Zero Trust into the Control Plane (Policy Engine + Policy Administrator making continuous trust decisions from device posture, identity, geo-velocity, and risk signals) and the Data Plane (subject -> Policy Enforcement Point PEP -> enterprise resource). Implicit trust based solely on IP subnet or corporate VLAN is eliminated.',
            ],
          },
        ],
        referenceTable: {
          title: 'SY0-701 Cryptographic & PKI Quick Sheet',
          headers: ['Primitive / Protocol', 'Role on Exam', 'Required Security Standard'],
          rows: [
            { col1: 'AES-256-GCM / ChaCha20', col2: 'AEAD Symmetric Cipher', col3: 'Confidentiality + auth tag; fast hardware AES-NI' },
            { col1: 'ECDHE + ECDSA (TLS 1.3)', col2: 'Key Exchange + Auth', col3: 'Perfect Forward Secrecy; removes SHA-1/3DES/RC4' },
            { col1: 'Argon2id / bcrypt', col2: 'Password Storage KDF', col3: 'Memory/CPU-hard + unique salt per credential' },
            { col1: 'HMAC-SHA256', col2: 'Message Authentication', col3: 'Proves integrity + shared-secret possession' },
            { col1: 'OCSP Stapling', col2: 'Certificate Revocation', col3: 'Server caches signed CA status; avoids client CA ping' },
            { col1: 'TPM 2.0 vs. HSM', col2: 'Hardware Key Protection', col3: 'TPM = onboard endpoint PCR attestation; HSM = cluster' },
          ],
        },
        cliLab: {
          title: 'Inspect TLS Certificate Chain, Hashes & OCSP Locally',
          bashCommand:
            'echo -n "platypi-evidence" | sha256sum\nopenssl s_client -connect example.com:443 -servername example.com -status </dev/null 2>/dev/null | grep -iE "Verify return code|Protocol|Cipher|OCSP"',
          macosCommand:
            'echo -n "platypi-evidence" | shasum -a 256\nopenssl s_client -connect example.com:443 -servername example.com -status </dev/null 2>/dev/null | grep -iE "Verify return code|Protocol|Cipher|OCSP"',
          powershellCommand:
            '[BitConverter]::ToString([Security.Cryptography.SHA256]::Create().ComputeHash([Text.Encoding]::UTF8.GetBytes("platypi-evidence"))).Replace("-","").ToLower()\nTest-NetConnection -ComputerName example.com -Port 443',
          expectedObservation:
            'Verify return code: 0 (ok), Protocol: TLSv1.3, plus OCSP Response Status if stapled.',
        },
        examTrapWarning:
          'Exam Trap: CompTIA distinguishes hashes from HMACs and digital signatures. A raw SHA-256 hash verifies accidental corruption, NOT tampering by an attacker who can recalculate the hash. Authenticating the sender requires an HMAC (symmetric) or digital signature (asymmetric private key).',
        masteryChecklist: [
          'Explain why Perfect Forward Secrecy (ECDHE) protects past recordings after key compromise.',
          'Differentiate salted Argon2id password hashing from unsalted SHA-256.',
          'Identify Policy Engine vs. Policy Enforcement Point in a Zero Trust diagram.',
        ],
      },
      {
        id: 'sec-threats-ops',
        domainCode: '2.0',
        title: 'Module 02 · Threats, Mitigations, Incident Response (PICERL) & IAM',
        estimatedMinutes: 20,
        summary:
          'Recognize injection, SSRF, XSS, kerberoasting, pass-the-hash, and supply-chain attacks alongside NIST SP 800-61 incident response phases, ALE = SLE x ARO risk math, and SAML/OIDC federation.',
        objectives: [
          'Walk through all 6 NIST Incident Response steps in order (Preparation, Identification, Containment, Eradication, Recovery, Lessons Learned).',
          'Calculate quantitative risk: SLE = AV x EF, ALE = SLE x ARO.',
          'Distinguish SAML 2.0 (XML Assertions / IdP / SP) from OAuth 2.0 (Authorization Tokens) and OpenID Connect (Authentication JWT ID Tokens).',
          'Spot indicator patterns in DNS poisoning, BGP hijacking, LLM prompt/command injection, and Living-off-the-Land binaries (LOLBins).',
        ],
        sections: [
          {
            heading: 'NIST SP 800-61 Incident Response (PICERL)',
            body: [
              '1) Preparation: Playbooks, baselines, offline backups, jump bags, legal counsel contacts before any incident. 2) Identification (Detection & Analysis): Correlating SIEM alerts, IOCs (hashes, C2 IPs, domains) vs. IOAs (behavioral chains). 3) Containment: Isolating compromised VLAN/host cleanly—NEVER wipe volatile RAM before acquiring memory if forensics is required. 4) Eradication: Removing persistence (scheduled tasks, SSH authorized_keys, web shells) and patching root cause. 5) Recovery: Restoring from verified clean backups and monitoring closely. 6) Lessons Learned: Blameless post-mortem within 1–2 weeks updating detection rules and controls.',
            ],
          },
          {
            heading: 'Quantitative Risk & Governance (Domain 5.0)',
            body: [
              'Single Loss Expectancy (SLE) = Asset Value (AV) x Exposure Factor (EF). Annualized Loss Expectancy (ALE) = SLE x Annualized Rate of Occurrence (ARO). A security countermeasure is financially justified when (ALE_before - ALE_after) > Annual Cost of Safeguard (ACS).',
              'Remember Recovery Objectives: RTO (Recovery Time Objective = max tolerable downtime) and RPO (Recovery Point Objective = max tolerable data loss window, driving backup frequency). MTBF measures reliability; MTTR measures mean time to recover/repair.',
            ],
          },
        ],
        referenceTable: {
          title: 'IAM Federation & Attack Mitigation Matrix',
          headers: ['Protocol / Attack', 'Core Mechanism', 'Primary SY0-701 Mitigation'],
          rows: [
            { col1: 'SAML 2.0', col2: 'Enterprise XML SSO assertions (IdP -> SP)', col3: 'Signed assertions + short assertion lifetime + MFA' },
            { col1: 'OAuth 2.0 + OIDC', col2: 'Bearer access token + JWT ID token (REST/Mobile)', col3: 'PKCE for public clients; strict redirect_uri allowlist' },
            { col1: 'SSRF (Server-Side Req Forgery)', col2: 'App fetches attacker-controlled internal URL (169.254.169.254)', col3: 'IMDSv2 session tokens + outbound URL allowlist' },
            { col1: 'XSS vs. CSRF', col2: 'XSS executes JS in victim DOM; CSRF forges state request', col3: 'Context output encoding / CSP (XSS); Anti-CSRF token + SameSite (CSRF)' },
            { col1: 'Kerberoasting', col2: 'Requests RC4 TGS tickets & cracks offline', col3: 'Long gMSA passwords + AES-256 Kerberos only' },
            { col1: 'BCP / DR Metrics', col2: 'RPO vs. RTO vs. ALE', col3: 'RPO = data loss threshold; RTO = restore deadline' },
          ],
        },
        cliLab: {
          title: 'Enumerate Persistence Paths & Sudo/Account Auditing Safely',
          bashCommand:
            'grep -E ":(0|1000):" /etc/passwd\ncrontab -l 2>/dev/null; ls -la /etc/cron.* 2>/dev/null | head -n 20',
          macosCommand:
            'ls -la ~/Library/LaunchAgents /Library/LaunchDaemons 2>/dev/null | head -n 25',
          powershellCommand:
            'Get-ScheduledTask | Where-Object {$_.State -ne "Disabled"} | Select-Object TaskName,State | Format-Table -AutoSize',
          expectedObservation:
            'Baseline list of active UID 0 / interactive accounts and authorized startup persistence entries.',
        },
        examTrapWarning:
          'Exam Trap: When an active malware compromise occurs on a workstation, NEVER immediately reimage or reboot before isolating/capturing volatile artifacts if the scenario asks for forensic preservation. Order matters: Isolate (Contain) -> Acquire volatile state -> Eradicate -> Recover.',
        masteryChecklist: [
          'Compute SLE and ALE accurately on word problems in under 30 seconds.',
          'Distinguish OAuth 2.0 (delegated authorization) from OIDC (identity layer).',
          'Recall Containment vs. Eradication actions during a live security incident.',
        ],
      },
    ],
  },
  {
    id: 'network-plus',
    provider: 'CompTIA',
    examCode: 'N10-009',
    title: 'CompTIA Network+ (N10-009) Protocol, Subnetting & Troubleshooting',
    shortTitle: 'Network+ N10-009',
    targetRole: 'Network Engineer / Infrastructure Analyst / Wireless Auditor',
    passingScore: '720 / 900 (approx. 80%)',
    questionCount: 'Max 90 questions (MC + PBQs)',
    durationMinutes: 90,
    renewalCycle: '3 years (30 CEUs)',
    overview:
      'Complete N10-009 blueprint mastery covering OSI/TCP encapsulation, IPv4 CIDR & VLSM math, DNS/DHCP/BGP/OSPF internals, VLAN/802.1Q trunking, WPA3/RADIUS, and systematic troubleshooting.',
    domains: [
      { code: '1.0', title: 'Networking Concepts (OSI, Ports, Subnetting, Routing)', weightPct: 23 },
      { code: '2.0', title: 'Network Implementation (Switching, VLANs, Wireless)', weightPct: 20 },
      { code: '3.0', title: 'Network Operations (Monitoring, DR, Documentation)', weightPct: 19 },
      { code: '4.0', title: 'Network Security (802.1X, ACLs, Segmentation)', weightPct: 14 },
      { code: '5.0', title: 'Network Troubleshooting (Methodology, CLI, Layer 1-7)', weightPct: 24 },
    ],
    modules: [
      {
        id: 'net-osi-ports',
        domainCode: '1.0',
        title: 'Module 01 · OSI 7-Layer Stack, DNS Record Internals & Exam Ports',
        estimatedMinutes: 16,
        summary:
          'Lock down every OSI layer, PDU name, DNS record type (including CAA/SRV/PTR), and every TCP/UDP port tested on Network+ PBQs.',
        objectives: [
          'Map L1 Bits, L2 Frames (MAC / ARP / 802.1Q), L3 Packets (IP / ICMP / OSPF), L4 Segments/Datagrams (TCP/UDP) upward cleanly.',
          'Identify all 18 core TCP/UDP port numbers instantaneously under exam time pressure.',
          'Differentiate authoritative vs. recursive DNS queries, plus A, AAAA, CNAME, MX, NS, PTR, TXT, SRV, SOA, and CAA records.',
        ],
        sections: [
          {
            heading: 'OSI Model & Encapsulation Shortcuts',
            body: [
              'Layer 1 Physical (Hubs, Cat6a, Fiber SMF/MMF, Bits). Layer 2 Data Link (Switches, MAC OUI + device, ARP resolves IP -> MAC inside broadcast domain, Frames). Layer 3 Network (Routers, IPv4/IPv6, ICMP, NAT, Packets). Layer 4 Transport (TCP reliable 3-way handshake SYN -> SYN-ACK -> ACK vs. UDP connectionless low-latency DNS/DHCP/SNMP/VoIP).',
              'Layer 5 Session (RPC, NetBIOS, TLS session state), Layer 6 Presentation (TLS encryption, character encoding, JPEG/MIME), Layer 7 Application (HTTP/S, SSH, DNS, SMTP, IMAP). Exam tip: TLS operates across L5–L6 visually in older models, while firewalls/load balancers distinguish L4 (port/IP) from L7 (HTTP host/path inspection).',
            ],
          },
          {
            heading: 'High-Frequency DNS Records in OSINT & Net+',
            body: [
              'SOA holds primary nameserver + serial/refresh/retry/TTL timers. PTR maps IP -> hostname inside in-addr.arpa (IPv4) or ip6.arpa (IPv6). SRV points clients to service host+port (e.g., _ldap._tcp, _sip._tls). CAA restricts which Certificate Authorities may issue TLS certs for a domain—critical both for security hardening and passive OSINT recon.',
            ],
          },
        ],
        referenceTable: {
          title: 'Mandatory Network+ & Security+ Port Matrix',
          headers: ['Port(s)', 'Protocol', 'Encrypted / Purpose Notes'],
          rows: [
            { col1: '20 / 21 TCP', col2: 'FTP (Data / Control)', col3: 'Plaintext; use SFTP (22 TCP) or FTPS (989/990)' },
            { col1: '22 TCP', col2: 'SSH / SCP / SFTP', col3: 'Encrypted remote shell & file transfer' },
            { col1: '23 TCP', col2: 'Telnet', col3: 'Unencrypted CLI — always replace with SSH' },
            { col1: '25 / 587 / 465 TCP', col2: 'SMTP / Submission / SMTPS', col3: 'Mail transfer (25 server-to-server; 587 STARTTLS client)' },
            { col1: '53 UDP & TCP', col2: 'DNS (Do53) / DoT 853', col3: 'UDP normal queries; TCP zone transfers (AXFR) & >512B' },
            { col1: '67 / 68 UDP', col2: 'DHCP (DORA)', col3: 'Server 67, Client 68: Discover -> Offer -> Request -> Ack' },
            { col1: '80 / 443 TCP', col2: 'HTTP / HTTPS', col3: 'Web traffic (QUIC/HTTP3 uses 443 UDP)' },
            { col1: '123 UDP', col2: 'NTP', col3: 'Clock synchronization (critical for Kerberos 5m skew & logs)' },
            { col1: '161 / 162 UDP', col2: 'SNMP / SNMP Trap', col3: 'Always mandate SNMPv3 (authPriv SHA+AES), never v1/v2c' },
            { col1: '389 / 636 TCP', col2: 'LDAP / LDAPS', col3: 'Directory queries; Kerberos 88 TCP/UDP' },
            { col1: '445 TCP', col2: 'SMB', col3: 'Windows file sharing; restrict at perimeter (WannaCry/ransomware)' },
            { col1: '3389 TCP/UDP', col2: 'RDP', col3: 'Remote Desktop — place behind VPN / Jump Host' },
          ],
        },
        cliLab: {
          title: 'Inspect DNS Record Types & Active Socket Table Without Scanning',
          bashCommand:
            'dig +noall +answer example.com A AAAA MX NS TXT CAA\ndig +short -x 1.1.1.1\nss -tulnp 2>/dev/null || netstat -tuln',
          macosCommand:
            'dig +noall +answer example.com A AAAA MX NS TXT CAA\ndig +short -x 1.1.1.1\nlsof -i -P -n | grep LISTEN',
          powershellCommand:
            'Resolve-DnsName example.com -Type A,AAAA,MX,NS,TXT\nResolve-DnsName 1.1.1.1 -Type PTR\nGet-NetTCPConnection -State Listen | Select-Object LocalAddress,LocalPort,OwningProcess | Sort-Object LocalPort',
          expectedObservation:
            'Clear separation of authoritative DNS records and local daemon listening ports.',
        },
        examTrapWarning:
          'Exam Trap: Remember DHCP DORA uses UDP 67 (server) and UDP 68 (client), and DNS uses TCP (not just UDP) for zone transfers (AXFR) and oversized DNSSEC/TXT responses! Also remember: Syslog default is 514 UDP (6514 TCP for TLS).',
        masteryChecklist: [
          'Recite TCP/UDP ports 20–3389 without consulting notes.',
          'Trace DHCP DORA and ARP broadcast behavior across a router boundary (routers drop L2 broadcasts unless IP Helper / DHCP Relay is set).',
          'Explain why NTP clock drift breaks Kerberos authentication and SIEM correlation.',
        ],
      },
      {
        id: 'net-subnetting-routing',
        domainCode: '1.0',
        title: 'Module 02 · Fast IPv4 CIDR Subnetting, VLSM, VLANs & CompTIA Troubleshooting',
        estimatedMinutes: 20,
        summary:
          'Use the Magic Number / Block Size method to compute network, broadcast, usable host range, and wildcard masks in 15 seconds, plus master the 7-step CompTIA troubleshooting workflow.',
        objectives: [
          'Calculate network ID, first/last host, broadcast, and total usable hosts (2^h - 2) for any /16 through /32 prefix.',
          'Design Variable Length Subnet Masks (VLSM) largest-subnet-first without overlapping ranges.',
          'Contrast Trunk (802.1Q tagged) vs. Access (untagged) switch ports and Native VLAN mismatch errors.',
          'Apply all 7 steps of CompTIA Network+ Troubleshooting Methodology.',
        ],
        sections: [
          {
            heading: '15-Second Block Size (Magic Number) Subnetting',
            body: [
              'Take CIDR /n between /25 and /30. Find host bits h = 32 - n. Block size = 2^h in the 4th octet (e.g., /26 has h=6, block size = 64; mask = 256 - 64 = 192 -> 255.255.255.192). The subnets start at multiples of 64: .0, .64, .128, .192. Broadcast is always (next subnet - 1), e.g., .63 for the first subnet. Usable hosts = 64 - 2 = 62 (.1 to .62).',
              'For /17 through /24, compute the exact same block size in the 3rd octet! Example: /22 borrows 6 bits in 3rd octet (h3 = 24 - 22 = 2 -> block size = 4 in 3rd octet -> mask 255.255.252.0 -> 2^(32-22) - 2 = 1022 usable hosts). Special case: /31 (RFC 3021) is used on point-to-point router links with 2 usable IPs and no broadcast; /32 is a single host route.',
            ],
          },
          {
            heading: '7-Step CompTIA Troubleshooting Methodology',
            body: [
              '1) Identify the problem (gather info, question users, identify symptoms, duplicate problem). 2) Establish a theory of probable cause (question the obvious; consider OSI bottom-up or top-down). 3) Test the theory to determine cause (if confirmed -> move on; if not -> re-establish new theory or escalate). 4) Establish a plan of action & implement solution. 5) Verify full system functionality & implement preventive measures. 6) Document findings, actions, and outcomes.',
            ],
          },
        ],
        referenceTable: {
          title: 'IPv4 CIDR Quick Reference (/24 to /32)',
          headers: ['CIDR', 'Subnet Mask (4th Octet)', 'Block Size / Usable Hosts'],
          rows: [
            { col1: '/24', col2: '255.255.255.0', col3: '256 total / 254 usable hosts' },
            { col1: '/25', col2: '255.255.255.128', col3: '128 total / 126 usable hosts' },
            { col1: '/26', col2: '255.255.255.192', col3: '64 total / 62 usable hosts' },
            { col1: '/27', col2: '255.255.255.224', col3: '32 total / 30 usable hosts' },
            { col1: '/28', col2: '255.255.255.240', col3: '16 total / 14 usable hosts' },
            { col1: '/29', col2: '255.255.255.248', col3: '8 total / 6 usable hosts' },
            { col1: '/30', col2: '255.255.255.252', col3: '4 total / 2 usable (point-to-point)' },
            { col1: '/32', col2: '255.255.255.255', col3: '1 host route (loopback / ACL single IP)' },
          ],
        },
        cliLab: {
          title: 'Inspect Local IPv4 Interfaces, Routes & Path Diagnostics',
          bashCommand: 'ip -br addr show\nip route show\ntraceroute -n -m 8 1.1.1.1 2>/dev/null || ping -c 2 1.1.1.1',
          macosCommand: 'ifconfig | grep -E "inet |flags="\nnetstat -rn -f inet | head -n 15\ntraceroute -n -m 8 1.1.1.1',
          powershellCommand:
            'Get-NetIPAddress -AddressFamily IPv4 | Select-Object InterfaceAlias,IPAddress,PrefixLength | Format-Table -AutoSize\nGet-NetRoute -AddressFamily IPv4 | Select-Object -First 12 DestinationPrefix,NextHop',
          expectedObservation:
            'CIDR prefix length, default gateway next hop, and hop-by-hop latency.',
        },
        examTrapWarning:
          'Exam Trap: On Link-Local / APIPA troubleshooting PBQs, seeing 169.254.x.x means the host sent DHCP Discover and received NO reply (Layer 1/2 disconnect, wrong VLAN, or exhausted DHCP scope). Never forget RFC 1918 private ranges: 10.0.0.0/8, 172.16.0.0/12 (172.16–172.31 only!), and 192.168.0.0/16.',
        masteryChecklist: [
          'Verify any /24–/30 subnet using the built-in interactive CIDR calculator in Study Tools.',
          'Order VLSM allocations from largest required host count down to smallest.',
          'Recall Step 5 (Verify full functionality & preventive measures) before Step 6 (Document).',
        ],
      },
    ],
  },
  {
    id: 'cysa-plus',
    provider: 'CompTIA',
    examCode: 'CS0-003',
    title: 'CompTIA CySA+ (CS0-003) Threat Hunting, CVSS & Log Triage',
    shortTitle: 'CySA+ CS0-003',
    targetRole: 'Tier-2/3 SOC Analyst / Threat Hunter / Vulnerability Manager',
    passingScore: '750 / 900',
    questionCount: 'Max 85 questions (MC + log/PBQ scenarios)',
    durationMinutes: 165,
    renewalCycle: '3 years (60 CEUs)',
    overview:
      'Focuses on behavioral log analytics, CVSS v3.1 vector scoring and patch prioritization, YARA & Sigma detection engineering, HTTP/PCAP attack pattern spotting, and threat intelligence sharing (STIX/TAXII).',
    domains: [
      { code: '1.0', title: 'Security Operations & Threat Hunting', weightPct: 33 },
      { code: '2.0', title: 'Vulnerability Management (CVSS, Remediation)', weightPct: 30 },
      { code: '3.0', title: 'Incident Response & Management', weightPct: 20 },
      { code: '4.0', title: 'Reporting & Communication', weightPct: 17 },
    ],
    modules: [
      {
        id: 'cysa-cvss-vuln',
        domainCode: '2.0',
        title: 'Module 01 · Decoding CVSS v3.1 Vectors, Patch Prioritization & YARA/Sigma',
        estimatedMinutes: 18,
        summary:
          'Read raw CVSS v3.1 vector strings during CySA+ scenario questions, filter true positives vs. false positives, and write portable Sigma/YARA detections.',
        objectives: [
          'Parse every field in CVSS:3.1/AV:N/AC:L/PR:N/UI:N/S:C/C:H/I:H/A:H fluently.',
          'Prioritize remediation beyond raw CVSS using exploit availability (KEV), asset criticality, and network exposure.',
          'Understand STIX 2.1 structured threat objects transported over TAXII 2.1 HTTPS feeds.',
        ],
        sections: [
          {
            heading: 'Reading CVSS v3.1 Vector Strings Under Clock Pressure',
            body: [
              'Attack Vector (AV): N (Network / internet-facing = worst), A (Adjacent LAN/Wi-Fi), L (Local shell), P (Physical). Attack Complexity (AC): L (Low / repeatable) vs. H (High / race condition). Privileges Required (PR): N (Unauthenticated), L (Standard user), H (Admin). User Interaction (UI): N (Zero-click) vs. R (Victim must click/open). Scope (S): C (Changed—breaks out of sandbox/container/tenant, e.g., hypervisor escape or XSS!) vs. U (Unchanged).',
              'CySA+ heavily tests remediation judgment: a CVSS 9.8 vulnerability inside an air-gapped print lab may rank LOWER in immediate patching priority than a CVSS 7.8 vulnerability actively exploited in the wild (CISA KEV) on your internet-facing VPN gateway.',
            ],
          },
          {
            heading: 'True/False Positives & Detection Rules',
            body: [
              'A credentialed vulnerability scanner authenticates via SSH/WinRM to read exact installed package versions, eliminating banner-grab false positives that unauthenticated external scans suffer from. Always verify scanner false positives by checking installed patch/backport version rather than blindly trusting a TLS/OpenSSH version string on Debian/RHEL.',
            ],
          },
        ],
        referenceTable: {
          title: 'CVSS v3.1 Base Metric Priorities (High-Risk Indicators)',
          headers: ['Metric Code', 'Highest Risk Value', 'Operational Significance'],
          rows: [
            { col1: 'AV:N / AC:L', col2: 'Network + Low Complexity', col3: 'Wormable or remotely reachable without special conditions' },
            { col1: 'PR:N / UI:N', col2: 'No Auth + Zero-Click', col3: 'Pre-authentication RCE (highest emergency priority)' },
            { col1: 'S:C', col2: 'Scope Changed', col3: 'Impacts resources beyond the vulnerable component itself' },
            { col1: 'C:H / I:H / A:H', col2: 'Full Triad Compromise', col3: 'Arbitrary data read, file/config write, and DoS impact' },
            { col1: 'Credentialed Scan', col2: 'Authenticated Local Check', col3: 'Lowest false-positive rate for OS & library patches' },
          ],
        },
        cliLab: {
          title: 'Log & IOC Frequency Analysis in Pure CLI',
          bashCommand:
            'printf "203.0.113.9 GET /wp-login.php 401\\n203.0.113.9 POST /xmlrpc.php 200\\n198.51.100.4 GET /index.html 200\\n" | awk \'{print $1, $3, $4}\' | sort | uniq -c | sort -nr',
          macosCommand:
            'printf "203.0.113.9 GET /wp-login.php 401\\n203.0.113.9 POST /xmlrpc.php 200\\n198.51.100.4 GET /index.html 200\\n" | awk \'{print $1, $3, $4}\' | sort | uniq -c | sort -nr',
          powershellCommand:
            '@("203.0.113.9 GET /wp-login.php 401","203.0.113.9 POST /xmlrpc.php 200") | Group-Object | Sort-Object Count -Descending',
          expectedObservation:
            'Grouped frequency counts highlighting repeated brute-force or abnormal HTTP 200 POST responses.',
        },
        examTrapWarning:
          'Exam Trap: On CySA+ log questions, look closely at HTTP status codes AND user-agent/byte lengths! A SQL injection payload returning HTTP 500 or HTTP 200 with unusually large response bytes signals impact far differently from repeated 404 probes.',
        masteryChecklist: [
          'Decode any CVSS v3.1 vector without looking up a calculator.',
          'Explain why compensating controls (WAF virtual patch / segmentation) mitigate downtime when immediate reboot is blocked.',
          'Spot encoded PowerShell (`-enc`), reverse shells, and DNS tunneling (high-entropy long subdomains) in SIEM logs.',
        ],
      },
    ],
  },
  {
    id: 'giac-gosi',
    provider: 'GIAC / Practical OSINT',
    examCode: 'GOSI / SEC497',
    title: 'GIAC Practical OSINT (GOSI) & Intelligence Tradecraft Track',
    shortTitle: 'GIAC GOSI OSINT',
    targetRole: 'OSINT Investigator / Threat Intelligence Analyst / Red-Team Recon',
    passingScore: '71% (GIAC Open-Book Indexing)',
    questionCount: '75–106 questions (practical & scenario)',
    durationMinutes: 120,
    renewalCycle: '4 years (36 CPEs)',
    overview:
      'End-to-end OSINT mastery: the 5-step Intelligence Cycle, Google & Shodan dorks, Certificate Transparency, BGP/ASN & passive DNS correlation, EXIF/PDF metadata extraction, sock-puppet OPSEC, and cryptographic evidence handling.',
    domains: [
      { code: '1.0', title: 'Intelligence Cycle, Scoping & Legal/Ethical Boundaries', weightPct: 18 },
      { code: '2.0', title: 'Infrastructure OSINT (DNS, CT Logs, ASN/BGP, RDAP)', weightPct: 26 },
      { code: '3.0', title: 'Search Engine Operators, Archives & Code Leaks', weightPct: 22 },
      { code: '4.0', title: 'Media Verification, EXIF/GEOINT & Pivot Verification', weightPct: 18 },
      { code: '5.0', title: 'Analyst OPSEC, Sock Puppets & Chain of Custody', weightPct: 16 },
    ],
    modules: [
      {
        id: 'gosi-infra-recon',
        domainCode: '2.0',
        title: 'Module 01 · Passive Infrastructure Mapping: RDAP, CT Logs, BGP/ASN & SPF Pivots',
        estimatedMinutes: 19,
        summary:
          'Map an organization external footprint from public DNS, Certificate Transparency (crt.sh), SPF include chains, and ASN CIDR allocations without sending a single packet to target servers.',
        objectives: [
          'Trace organizational acquisitions and cloud vendors from TXT SPF records (`include:`, `ip4:`) and MX servers.',
          'Enumerate subdomains via Certificate Transparency logs rather than noisy DNS brute forcing.',
          'Differentiate modern JSON-based RDAP (RFC 7480+) from legacy port-43 WHOIS.',
        ],
        sections: [
          {
            heading: 'Why Passive OSINT Sends Zero Packets to the Target',
            body: [
              'Active scanning (Nmap SYN scans, Gobuster directory brute-forcing) hits the target firewall, IPS, and web logs directly. True passive OSINT queries third-party authoritative registries and public mirrors: Certificate Transparency logs (crt.sh, Censys), BGP route views / RIRs (ARIN/RIPE/APNIC via RDAP), public recursive DNS caches, Wayback Machine snapshots, and search engine caches.',
              'High-signal pivot technique: Inspecting a domain TXT record often reveals the entire SaaS stack (`_spf.google.com`, `spf.protection.outlook.com`, `sendgrid.net`, verification tokens for Atlassian, GitHub, DocuSign, or Zendesk), giving defenders an instant shadow-IT inventory.',
            ],
          },
          {
            heading: 'Google Dorking & Code Repository Hygiene',
            body: [
              'Master surgical search operators: `site:example.com -www` (exclude main marketing host), `filetype:pdf` or `ext:env` / `ext:yml` (document & config exposure checks), `intitle:"index of"` (directory listings), `inurl:admin`. Remember: `-` negates terms, quotes `"..."` enforce exact phrase, and `OR` (uppercase) broadens pivots.',
            ],
          },
        ],
        referenceTable: {
          title: 'Core Passive OSINT Pivot Sources',
          headers: ['Pivot Artifact', 'Registry / Mechanism', 'Defensive Intelligence Yielded'],
          rows: [
            { col1: 'Certificate Transparency', col2: 'RFC 6962 Append-Only Public Logs (crt.sh)', col3: 'Every publicly trusted TLS SAN/subdomain ever issued' },
            { col1: 'RDAP / ASN Prefix', col2: 'HTTPS JSON (rdap.arin.net / ipinfo / bgp.he.net)', col3: 'Allocated IP blocks, abuse contact, upstream transit' },
            { col1: 'DNS TXT (SPF / DMARC)', col2: 'Authoritative TXT queries', col3: 'SaaS mail senders, spoof resistance (`p=reject`), shadow SaaS' },
            { col1: 'CAA Records', col2: 'DNS Type 257', col3: 'Authorized Certificate Authorities (`issuewild`, `iodef`)' },
            { col1: 'Google / Shodan Operators', col2: '`site:`, `asn:`, `ssl.cert.subject.cn:`', col3: 'Indexed docs, exposed banners without touching hosts directly' },
          ],
        },
        cliLab: {
          title: 'Passive Multi-Record Domain + ASN/RDAP Footprinting',
          bashCommand:
            'TARGET="example.com"\ndig +short "$TARGET" A AAAA MX NS TXT\ndig +short "_dmarc.$TARGET" TXT\ndig +short "$TARGET" CAA',
          macosCommand:
            'TARGET="example.com"\ndig +short "$TARGET" A AAAA MX NS TXT\ndig +short "_dmarc.$TARGET" TXT\ndig +short "$TARGET" CAA',
          powershellCommand:
            '$target = "example.com"\nResolve-DnsName $target -Type A,AAAA,MX,NS,TXT | Format-Table -AutoSize\nResolve-DnsName "_dmarc.$target" -Type TXT -ErrorAction SilentlyContinue',
          expectedObservation:
            'Full mail routing, SaaS integrations in SPF, DMARC policy enforcement (`p=none|quarantine|reject`), and CAA posture.',
        },
        examTrapWarning:
          'Exam Trap: Querying a target authoritative nameserver directly creates DNS logs at the target edge; in high-sensitivity GIAC OSINT scenarios, query via public recursive/cached datasets or historical passive DNS mirrors, and NEVER click tracking URLs or download executables inside an attribution-sensitive session without an isolated VM/VPN sock-puppet profile.',
        masteryChecklist: [
          'Read an SPF record and explain the critical difference between `-all` (HardFail) and `~all` (SoftFail) vs. `?all` (Neutral).',
          'Interpret DMARC `p=none` vs. `p=quarantine` vs. `p=reject` and `rua=` telemetry.',
          'Document every OSINT artifact with UTC ISO-8601 timestamp, source URL, and SHA-256 hash.',
        ],
      },
      {
        id: 'gosi-opsec-metadata',
        domainCode: '5.0',
        title: 'Module 02 · Metadata Forensics (EXIF/XML), Attribution OPSEC & Evidence Hashing',
        estimatedMinutes: 17,
        summary:
          'Identify hidden GPS coordinates, serial numbers, and internal usernames inside photos/PDFs/Office docs, and build leak-proof investigative isolation workflows.',
        objectives: [
          'Extract and sanitize EXIF, XMP, and OOXML (`docProps/core.xml`) metadata prior to public release.',
          'Verify sock-puppet isolation (compartmentalized browser profile, non-attributed SIM/VoIP, DNS-leak-free exit IP, timezone alignment).',
          'Maintain admissible forensic chain of custody via WORM/read-only capture and cryptographic hashing.',
        ],
        sections: [
          {
            heading: 'What Documents Leak Before You Notice',
            body: [
              'DOCX, XLSX, and PPTX files are standard ZIP archives containing `docProps/core.xml` and `docProps/app.xml`, frequently preserving the creator full name, company organization string, internal file server UNC paths (`\\\\fs01\\corp\\...`), and revision count. PDFs store Producer, CreatorTool (`Adobe Illustrator` / `Microsoft Word`), and incremental-save previous states.',
              'Camera RAW/JPEG files embed GPS Latitude/Longitude, Altitude, Camera Body Serial Number, Lens model, and exact sub-second timestamps in EXIF tags—even when the visible image hides street signs.',
            ],
          },
          {
            heading: 'Attribution & Browser Leak Prevention',
            body: [
              'Do NOT merely open Incognito mode on your personal Chrome browser! Incognito still shares your home residential IP, TLS JA3/JA4 fingerprint, WebRTC local/public IP candidates, system timezone/fonts, and OS canvas hash. Real OSINT OPSEC separates identity tiers cleanly using dedicated VM/containers, isolated DNS-over-HTTPS/VPN egress, disabled WebRTC, and zero cross-account cookies or phone numbers.',
            ],
          },
        ],
        referenceTable: {
          title: 'Metadata & OPSEC Countermeasure Checklist',
          headers: ['Leak Channel', 'Where It Appears', 'Sanitization / Control'],
          rows: [
            { col1: 'EXIF GPS / Serials', col2: 'Smartphone JPEG/HEIC, Field Photos', col3: '`exiftool -all= photo.jpg` before publishing' },
            { col1: 'OOXML / PDF Streams', col2: '`docProps/core.xml`, PDF `/Info` dict', col3: '`mat2` or `qpdf --linearize` + inspect XML entries' },
            { col1: 'WebRTC & DNS Leaks', col2: 'Direct UDP STUN & ISP DNS queries', col3: 'Disable WebRTC peer connections + route DNS inside VPN' },
            { col1: 'Reverse Lookup Alert', col2: 'Target analytics, LinkedIn "Who viewed you"', col3: 'Use cached mirrors or non-attributed research account' },
            { col1: 'Evidence Chain of Custody', col2: 'Screenshots, PCAP, HTML captures', col3: 'Compute SHA-256 immediately + UTC timestamp log' },
          ],
        },
        cliLab: {
          title: 'Strip Metadata & Hash Preserved Evidence Files',
          bashCommand:
            'sha256sum ./platypi-manifest.json 2>/dev/null || echo "Run on target artifact file"\n# To sanitize an image before sharing:\n# exiftool -all= -overwrite_original photo.jpg',
          macosCommand:
            'shasum -a 256 ./package.json\nmdls ./package.json | head -n 15',
          powershellCommand:
            'Get-FileHash ./package.json -Algorithm SHA256 | Format-List',
          expectedObservation:
            'Deterministic 64-hex SHA-256 digest usable as tamper-evident evidence proof.',
        },
        examTrapWarning:
          'Exam Trap: Calling `exiftool -all=` on a PDF only strips XMP/PDF header metadata—old revisions may remain inside incremental PDF object streams! Always flatten or use `mat2` / print-to-clean-PDF when deep document sanitization is required.',
        masteryChecklist: [
          'Explain why Incognito mode does not protect IP, WebRTC, or browser fingerprinting.',
          'List at least 4 metadata fields hidden inside DOCX (`core.xml`) and JPEG (EXIF).',
          'Record SHA-256 hashes immediately upon capture collection.',
        ],
      },
    ],
  },
  {
    id: 'pentest-plus',
    provider: 'CompTIA',
    examCode: 'PT0-003',
    title: 'CompTIA PenTest+ (PT0-003) Authorized Scoping, Scanning & Reporting',
    shortTitle: 'PenTest+ PT0-003',
    targetRole: 'Authorized Penetration Tester / Purple Team Operator',
    passingScore: '750 / 900',
    questionCount: 'Max 85 questions (MC + PBQs)',
    durationMinutes: 165,
    renewalCycle: '3 years (60 CEUs)',
    overview:
      'Authorized engagement lifecycle: Rules of Engagement (RoE), Master Service Agreements (MSA), scope verification, Nmap scan flags, vulnerability validation, privilege escalation taxonomy, and executive remediation reporting.',
    domains: [
      { code: '1.0', title: 'Engagement Management (RoE, Scope, Compliance)', weightPct: 13 },
      { code: '2.0', title: 'Reconnaissance & Enumeration (OSINT, Nmap, Services)', weightPct: 21 },
      { code: '3.0', title: 'Vulnerability Discovery & Analysis', weightPct: 17 },
      { code: '4.0', title: 'Attacks & Exploits (Web, Network, Cloud, Wireless)', weightPct: 35 },
      { code: '5.0', title: 'Post-Exploitation & Lateral Movement + Reporting', weightPct: 14 },
    ],
    modules: [
      {
        id: 'pt-scope-nmap',
        domainCode: '2.0',
        title: 'Module 01 · Rules of Engagement (RoE), Scope Guards & Nmap Flag Precision',
        estimatedMinutes: 17,
        summary:
          'Never touch an out-of-scope IP/domain, distinguish Black/Gray/Crystal Box testing, and read every Nmap flag combination accurately for PT0-003.',
        objectives: [
          'Differentiate SOW (Statement of Work), MSA (Master Service Agreement), NDA, and RoE (Rules of Engagement).',
          'Decide when to escalate immediately (active breach discovered, scope ambiguity, critical outage).',
          'Identify Nmap flags: `-sS` (SYN stealth, root), `-sT` (full TCP connect), `-sU` (UDP), `-sV` (service version), `-O` (OS fingerprint), `-Pn` (skip host discovery), `-p-` (all 65,535 TCP ports).',
        ],
        sections: [
          {
            heading: 'Authorization First: Never Operate Outside Signed Scope',
            body: [
              'In CompTIA PenTest+, legal authorization overrides every technical choice. The Master Service Agreement (MSA) establishes high-level commercial terms; the Statement of Work (SOW) defines deliverables and timelines; the Rules of Engagement (RoE) specifies exact IP CIDRs, maintenance windows, permitted vs. prohibited techniques (e.g., no DoS, no social engineering), and emergency escalation contacts.',
              'If a tester discovers signs of an active real-world compromise (webshell, unknown domain admin, active C2 beacon) on a client system during a test: STOP testing that vector and notify the designated emergency client contact immediately per RoE.',
            ],
          },
          {
            heading: 'Reading Nmap Output & Timing Flags',
            body: [
              'Nmap states: `open` (daemon listening), `closed` (RST returned—host is alive!), `filtered` (firewall dropped packets silently or returned ICMP admin-prohibited). Timing templates range from `-T0` (paranoid) to `-T5` (insane); `-T4` is common in internal labs while `-T1/-T2` avoids tripping fragile IDS thresholds or overwhelming embedded OT/IoT.',
            ],
          },
        ],
        referenceTable: {
          title: 'PT0-003 Nmap & Enumeration Reference',
          headers: ['Flag / Concept', 'Behavior', 'When Tested on Exam'],
          rows: [
            { col1: 'nmap -sS -sV -Pn', col2: 'SYN half-open + version probe without ping', col3: 'Target blocks ICMP Echo; requires raw socket privilege' },
            { col1: 'nmap -sT', col2: 'Full 3-way TCP Connect handshake', col3: 'Non-privileged user / ProxyChains / noisy logs' },
            { col1: 'nmap -sU --top-ports 50', col2: 'UDP probe (SNMP 161, DNS 53, TFTP 69, NTP 123)', col3: 'TCP-only scans miss SNMP community string exposures' },
            { col1: 'closed vs. filtered', col2: 'RST packet vs. dropped/no response', col3: 'Closed confirms target host reached; filtered = firewall' },
            { col1: 'Unknown Environment (Black Box)', col2: 'Zero prior topology/credentials given', col3: 'Simulates external attacker; needs heavier OSINT phase' },
          ],
        },
        cliLab: {
          title: 'Safe Scope Validation & Loopback Service Check',
          bashCommand:
            'python3 -c "import ipaddress; n=ipaddress.ip_network(\'192.0.2.0/24\'); print(\'Authorized lab scope hosts:\', n.num_addresses-2, \'range:\', list(n.hosts())[0], \'-\', list(n.hosts())[-1])"',
          macosCommand:
            'python3 -c "import ipaddress; n=ipaddress.ip_network(\'192.0.2.0/24\'); print(\'Authorized lab scope hosts:\', n.num_addresses-2, \'range:\', list(n.hosts())[0], \'-\', list(n.hosts())[-1])"',
          powershellCommand:
            '$ip=[ipaddress]"192.0.2.10"; Write-Output "Use Test-NetConnection only inside approved RoE scope: $ip"',
          expectedObservation:
            'Exact CIDR boundary verification before authorizing any active lab command.',
        },
        examTrapWarning:
          'Exam Trap: Seeing `-sn` (Ping Scan) disables PORT scanning completely (it only performs host discovery), whereas `-Pn` does the exact opposite: it SKIPS host discovery and scans ports assuming the target is online!',
        masteryChecklist: [
          'Distinguish `-Pn` (treat all hosts online) from `-sn` (host discovery only, no ports).',
          'State exact protocol when discovering an existing attacker webshell mid-engagement (halt & escalate immediately).',
          'Match `closed` (TCP RST received) vs. `filtered` (firewall timeout/ICMP unreach) on scan output.',
        ],
      },
    ],
  },
];

export const OSINT_INFO_BLOG_POSTS: OsintInfoBlogPost[] = [
  {
    id: 'blog-passive-recon-blueprint',
    category: 'Passive Recon',
    title: 'The Passive Reconnaissance Blueprint: Mapping Infrastructure Without Touching the Target',
    subtitle: 'How Certificate Transparency, BGP ASN tables, and RDAP expose full organizational footprints cleanly.',
    readMinutes: 7,
    certAlignment: 'CompTIA Security+ SY0-701 · GIAC GOSI · PenTest+ PT0-003',
    tldr: 'Before running a single active packet probe, 80% of an organization external edge—subdomains, cloud CDNs, SaaS mail providers, and historical acquisitions—is already documented inside public append-only registries.',
    sections: [
      {
        heading: '1. Start with ASN & Netblock Ownership (RDAP over Legacy WHOIS)',
        paragraphs: [
          'Legacy port-43 WHOIS output varies arbitrarily between Registrars and RIRs (ARIN, RIPE NCC, APNIC, LACNIC, AFRINIC), making scripted parsing fragile. Modern Registration Data Access Protocol (RDAP, RFC 7480+) returns structured HTTPS JSON objects listing registered organization entities, abuse contacts, registration dates, and parent CIDR blocks.',
          'Once you confirm the organization Autonomous System Number (ASN), you can inspect all announced BGP prefixes without touching any server owned by the organization—crucial both for external attack-surface inventorying by defenders and disciplined scope verification by testers.',
        ],
        commandSnippet: 'curl -s https://rdap.arin.net/registry/ip/192.0.2.1 | head -n 25',
        keyTakeaway: 'RDAP supersedes WHOIS with structured, authenticated-mirror HTTPS JSON.',
      },
      {
        heading: '2. Certificate Transparency (crt.sh) Finds Forgotten Subdomains',
        paragraphs: [
          'Public browsers require publicly trusted TLS certificates to be logged in append-only Certificate Transparency (CT) servers. Even internal-sounding staging hosts (`staging-api.corp.example`) appear permanently in CT logs the moment an engineer obtains a Let’s Encrypt or commercial certificate for them.',
          'Important analytical nuance: a hostname appearing in CT logs does not prove it still resolves in DNS today. Always cross-reference historical CT SAN entries with passive DNS resolution before classifying an asset as live.',
        ],
        keyTakeaway: 'CT logs reveal shadow-IT and staging subdomains with zero target interaction.',
      },
    ],
  },
  {
    id: 'blog-email-auth-forensics',
    category: 'Infrastructure & DNS',
    title: 'Reading SPF, DKIM, DMARC, and ARC Headers Like a Tier-3 SOC Analyst',
    subtitle: 'Why `v=spf1` alone fails against Lookalike/Display-Name Spoofing and how `p=reject` stops domain forgery.',
    readMinutes: 6,
    certAlignment: 'CompTIA Security+ (2.0/4.0) · CySA+ (1.0) · Network+ N10-009',
    tldr: 'SPF only authenticates the hidden SMTP Envelope From (Return-Path), NOT the visible `From:` header the user reads. Only DMARC alignment ties SPF or DKIM back to the visible `From:` domain.',
    sections: [
      {
        heading: '1. The Classic SPF Misconception',
        paragraphs: [
          'Many certification candidates assume a strict `v=spf1 ip4:203.0.113.10 -all` prevents someone from spoofing `ceo@company.com`. In reality, an attacker can send mail with SMTP `MAIL FROM: <bounce@attacker-domain.xyz>` (which passes SPF on `attacker-domain.xyz`!) while setting the visible MIME `From: "CEO" <ceo@company.com>`.',
          'That is why DMARC exists: DMARC mandates Identifier Alignment—either the verified SPF Return-Path domain OR the valid DKIM `d=` signing domain MUST match the organizational `From:` header domain before `p=quarantine` or `p=reject` allows delivery.',
        ],
        commandSnippet: 'dig +short TXT example.com && dig +short TXT _dmarc.example.com',
        keyTakeaway: 'SPF validates Envelope Return-Path; DMARC enforces alignment with visible From:.',
      },
      {
        heading: '2. DNS Lookup Limit (The 10-Lookup SPF Trap)',
        paragraphs: [
          'RFC 7208 caps SPF evaluation at 10 mechanisms requiring DNS queries (`include`, `a`, `mx`, `ptr`, `exists`, `redirect`). Exceeding 10 triggers a `PermError`, causing strict receivers to drop legitimate transactional email silently. Operators regularly audit `include:` nesting depth during OSINT and hardening engagements.',
        ],
        keyTakeaway: 'Keep recursive SPF `include:` chains strictly <= 10 DNS lookups to avoid PermError.',
      },
    ],
  },
  {
    id: 'blog-metadata-chain-of-custody',
    category: 'Metadata & OPSEC',
    title: 'Metadata Forensics, Browser Leak Hardening & Evidence Chain of Custody',
    subtitle: 'Prevent accidental investigator attribution and preserve forensically sound evidence across mobile and Pi 5 field rigs.',
    readMinutes: 6,
    certAlignment: 'GIAC GOSI · Security+ (4.0) · Digital Forensics',
    tldr: 'An investigation can be ruined either by leaking your real identity to the subject or by breaking evidence integrity before analysis. Hash first, isolate sessions cleanly, and scrub outbound deliverables.',
    sections: [
      {
        heading: '1. Order of Volatility (RFC 3227)',
        paragraphs: [
          'Every CompTIA and GIAC forensics question tests RFC 3227 capture order from most volatile to least volatile: CPU registers/cache -> Routing tables, ARP cache, process table, kernel stats, RAM -> Temporary filesystem (/tmp) -> Disk / NVMe storage -> Remote logging/monitoring data -> Physical configuration & archival media.',
          'Never run installer tools or GUI cleaners on a suspect system before imaging RAM and hashing key artifacts; every write mutates timestamps and potentially overwrites unallocated evidence.',
        ],
        keyTakeaway: 'Acquire volatile RAM/network tables before disk; compute SHA-256 on original captures immediately.',
      },
      {
        heading: '2. Why Sock-Puppet Profiles Need Isolated Network + Browser State',
        paragraphs: [
          'Cross-contaminating personal accounts (logged-in Google/GitHub cookies, synced Chrome bookmarks, shared mobile push tokens) with research personas is the #1 OSINT OPSEC failure. Keep a clean dedicated OS profile/container, match browser timezone/locale to the exit VPN region, and never inspect suspicious documents outside a disposable sandbox.',
        ],
        keyTakeaway: 'Isolate cookies, WebRTC, DNS egress, and OS fingerprints—Incognito alone is insufficient.',
      },
    ],
  },
  {
    id: 'blog-pbq-exam-survival',
    category: 'Exam Strategy',
    title: 'CompTIA & GIAC PBQ Survival Guide: Solving Subnetting, ACLs & Log Scenarios Under Clock Pressure',
    subtitle: 'Tactics used by top-scoring operators to pass SY0-701, N10-009, CS0-003, and PT0-003 on the first attempt.',
    readMinutes: 5,
    certAlignment: 'All CompTIA & GIAC Exams (SY0-701, N10-009, CS0-003, PT0-003)',
    tldr: 'Skip Performance-Based Questions (PBQs) during your first 60 seconds, knock out rapid multiple-choice questions to bank time, then solve PBQs methodically with your scratchpad.',
    sections: [
      {
        heading: '1. The Two-Pass Clock Strategy',
        paragraphs: [
          'CompTIA exams front-load 2 to 6 complex drag-and-drop or terminal simulation PBQs as Questions 1–5. Candidates routinely burn 25 minutes on Q1 and run out of time on easy points at Q75. Best practice: Flag the PBQs immediately, breeze through the remaining 80 multiple-choice items at ~45 seconds each, then return to solve every PBQ calmly with 35+ minutes remaining.',
          'Before clicking into Q1, write your brain-dump onto the erasable whiteboard/scratchpad: the `/24`–`/30` CIDR block-size row (`128, 64, 32, 16, 8, 4`), symmetric vs. asymmetric keys, and PICERL.',
        ],
        keyTakeaway: 'Flag front-loaded PBQs on Pass 1, clear fast points, and return with 35+ minutes left.',
      },
      {
        heading: '2. Firewall ACL Rule Order (First Match Wins)',
        paragraphs: [
          'On firewall configuration PBQs, ACLs evaluate strictly TOP TO BOTTOM and stop at the first match (`explicit permit` before broader `deny`, and `implicit deny any` at the bottom). Placing `deny ip any any` at line 1 silently blocks everything below it!',
        ],
        keyTakeaway: 'Most-specific rules ALWAYS go above broad deny/permit rules in top-down ACLs.',
      },
    ],
  },
  {
    id: 'blog-wireless-oui-rf-triage',
    category: 'Wireless & RF',
    title: 'Wireless, BLE & OUI Triage: Decoding Privacy MAC Bits, 802.1X/SAE & Beacon Frames',
    subtitle: 'Understanding locally administered randomized MAC addresses versus true vendor hardware fingerprints in passive surveys.',
    readMinutes: 5,
    certAlignment: 'Network+ (2.0/4.0) · Security+ (3.0) · Wireless Hygiene',
    tldr: 'Before tagging a random BSSID or smartphone probe as an unknown rogue vendor, check bit 1 of the first octet (second hex digit in `2, 6, A, E`): modern phones intentionally randomize MACs every scan.',
    sections: [
      {
        heading: '1. The Locally Administered Bit Rule (Bit 1 of Octet 0)',
        paragraphs: [
          'Look at the second hexadecimal character of any MAC address (e.g., `dA:42:...`). Convert that hex character to binary: if the `0x02` bit is `1`—meaning the second hex digit is **`2, 6, A, or E`**—the MAC is **Locally Administered** (software-set or privacy-randomized), NOT a hardware-burned IEEE OUI!',
          'Conversely, fixed access points, IP cameras, drones, and municipal sensors transmit Global Hardware OUIs (`0, 4, 8, C` in the second hex digit) matching IEEE MA-L allocations.',
        ],
        commandSnippet: 'ip link show | grep -i link/ether',
        keyTakeaway: 'Second hex nibble ending in 2/6/A/E indicates a randomized/locally administered MAC.',
      },
      {
        heading: '2. WPA2-PSK vs. WPA3-SAE & PMF (802.11w)',
        paragraphs: [
          'WPA2-PSK uses a 4-way handshake vulnerable to offline dictionary cracking once captured (`aircrack-ng` / `hashcat`). WPA3 replaces PSK with Simultaneous Authentication of Equals (SAE / Dragonfly key exchange) providing forward secrecy and blocking offline brute-force—paired with mandatory Protected Management Frames (PMF / 802.11w) that stop unauthenticated deauth floods.',
        ],
        keyTakeaway: 'WPA3-SAE eliminates offline 4-way handshake dictionary cracking and enforces PMF.',
      },
    ],
  },
];

export const CERT_PRACTICE_QUESTIONS: CertPracticeQuestion[] = [
  {
    id: 'q-sec-1',
    trackId: 'security-plus',
    domainCode: '1.0',
    questionType: 'multiple-choice',
    prompt:
      'An analyst captures encrypted HTTPS traffic today while the server RSA private key is later compromised two years later. Which TLS 1.3 key-exchange property ensures the archived sessions CANNOT be decrypted?',
    options: [
      'OCSP Stapling',
      'Perfect Forward Secrecy (ECDHE)',
      'HMAC-SHA256 integrity tags',
      'Salted Argon2id key derivation',
    ],
    correctIndex: 1,
    rationale:
      'Ephemeral Diffie-Hellman (ECDHE) negotiates unique, short-lived session keys per connection that are never derived directly from the long-term server private key.',
    examTip: 'Look for "past captured traffic remains safe after private key compromise" = Perfect Forward Secrecy.',
  },
  {
    id: 'q-sec-2',
    trackId: 'security-plus',
    domainCode: '2.0',
    questionType: 'pbq-scenario',
    prompt:
      'A web application fetches preview images from a user-supplied URL parameter (`?imgUrl=`). An attacker passes `http://169.254.169.254/latest/meta-data/iam/` and retrieves cloud IAM credentials. Which vulnerability occurred and what is the strongest AWS/cloud defense?',
    options: [
      'CSRF — add SameSite=Strict cookies',
      'Reflected XSS — enable Content-Security-Policy',
      'SSRF — enforce IMDSv2 session tokens + server-side URL allowlist',
      'SQL Injection — use parameterized prepared statements',
    ],
    correctIndex: 2,
    rationale:
      '169.254.169.254 is the cloud Instance Metadata Service reachable only from inside the server—classic Server-Side Request Forgery (SSRF). IMDSv2 requires PUT session headers + hop-limit controls.',
    examTip: '169.254.169.254 inside a URL parameter almost always signals SSRF on SY0-701 and PT0-003.',
  },
  {
    id: 'q-sec-3',
    trackId: 'security-plus',
    domainCode: '4.0',
    questionType: 'multiple-choice',
    prompt:
      'During an active ransomware outbreak on a finance workstation, a user asks whether to immediately wipe and reimage the machine. What should the SOC responder do FIRST according to NIST SP 800-61?',
    options: [
      'Wipe the drive immediately and restore yesterday backup',
      'Isolate the workstation from the network (contain) while preserving volatile memory/evidence',
      'Run Lessons Learned meeting with executive leadership',
      'Email all staff the suspected phishing attachment hash',
    ],
    correctIndex: 1,
    rationale:
      'Containment prevents lateral spread without destroying volatile forensic artifacts needed to identify entry vector and persistence.',
    examTip: 'Network isolation (disconnect/quarantine VLAN) comes BEFORE eradication or reimaging.',
  },
  {
    id: 'q-sec-4',
    trackId: 'security-plus',
    domainCode: '5.0',
    questionType: 'pbq-scenario',
    prompt:
      'A mobile fleet worth $200,000 has a 25% Exposure Factor (EF) if stolen, occurring at an Annualized Rate of Occurrence (ARO) of 0.40 per year. What is the Annualized Loss Expectancy (ALE)?',
    options: ['$50,000', '$20,000', '$80,000', '$12,500'],
    correctIndex: 1,
    rationale:
      'SLE = AV x EF = $200,000 x 0.25 = $50,000. ALE = SLE x ARO = $50,000 x 0.40 = $20,000 per year.',
    examTip: 'Always do two steps cleanly: SLE first (AV x EF), then multiply by ARO.',
  },
  {
    id: 'q-sec-5',
    trackId: 'security-plus',
    domainCode: '1.0',
    questionType: 'multiple-choice',
    prompt:
      'In a Zero Trust Architecture (NIST SP 800-207), which component sits directly inline on the Data Plane to allow, deny, or terminate a user session after receiving instructions from the Policy Administrator?',
    options: [
      'Policy Enforcement Point (PEP)',
      'Threat Intelligence Feed',
      'CDM System',
      'Certificate Revocation List (CRL)',
    ],
    correctIndex: 0,
    rationale:
      'The Policy Engine + Policy Administrator operate on the Control Plane, while the Policy Enforcement Point (PEP) gates traffic on the Data Plane.',
    examTip: 'Remember: Engine/Admin = Control Plane decisions; PEP = Data Plane gatekeeper.',
  },
  {
    id: 'q-net-1',
    trackId: 'network-plus',
    domainCode: '1.0',
    questionType: 'pbq-scenario',
    prompt:
      'An operator needs to split `192.168.40.0/24` into subnets supporting at least 28 usable hosts per segment while conserving IP space. Which CIDR prefix should be chosen, and what is the first subnet broadcast address?',
    options: [
      '/28 — Broadcast 192.168.40.15',
      '/27 — Broadcast 192.168.40.31',
      '/26 — Broadcast 192.168.40.63',
      '/29 — Broadcast 192.168.40.7',
    ],
    correctIndex: 1,
    rationale:
      '/27 provides 5 host bits: 2^5 - 2 = 30 usable hosts (fits 28 hosts cleanly!). Block size is 32, so the first subnet is .0–.31 with broadcast 192.168.40.31.',
    examTip: 'A /28 only yields 14 hosts (too small); /27 yields 30 usable hosts, beating /26 in IP conservation.',
  },
  {
    id: 'q-net-2',
    trackId: 'network-plus',
    domainCode: '1.0',
    questionType: 'multiple-choice',
    prompt:
      'Which DNS record type specifies which Certificate Authorities (CAs) are authorized to issue TLS certificates for a domain?',
    options: ['SOA', 'SRV', 'CAA', 'PTR'],
    correctIndex: 2,
    rationale:
      'Certification Authority Authorization (CAA, RFC 8659) lets domain owners restrict which CAs may issue certs for their hostnames.',
    examTip: 'CAA = CA Authorization; PTR = IP-to-name reverse lookup; SRV = service host/port.',
  },
  {
    id: 'q-net-3',
    trackId: 'network-plus',
    domainCode: '5.0',
    questionType: 'pbq-scenario',
    prompt:
      'A workstation boots on VLAN 20 and reports IP address `169.254.88.14` with subnet mask `255.255.0.0` and no default gateway. Other wired hosts on VLAN 20 work normally after re-plugging into a different wall jack, while this port shows link-up. What is the most likely issue?',
    options: [
      'Duplicate public IP conflict at the ISP router',
      'The access switch port is missing the correct VLAN / DHCP snooping trust or DHCP server is unreachable',
      'DNS port 53 TCP is blocked by the host firewall',
      'NTP clock skew exceeds 5 minutes',
    ],
    correctIndex: 1,
    rationale:
      '169.254.0.0/16 is APIPA (Link-Local), assigned automatically when DHCP Discover receives zero DHCP Offer responses within the broadcast domain.',
    examTip: '169.254.x.x = failed DHCP handshake, NEVER a DNS issue.',
  },
  {
    id: 'q-net-4',
    trackId: 'network-plus',
    domainCode: '2.0',
    questionType: 'multiple-choice',
    prompt:
      'Which pairing of legacy plaintext vs. encrypted management protocols is accurate for securing network gear (Exam objective 4.0)?',
    options: [
      'Telnet (23) -> SSH (22); SNMPv2c (161) -> SNMPv3 authPriv (161)',
      'SSH (23) -> Telnet (22); FTP (69) -> TFTP (21)',
      'HTTPS (80) -> HTTP (443); NTP (123) -> SMTP (25)',
      'RDP (445) -> SMB (3389); LDAP (636) -> LDAPS (389)',
    ],
    correctIndex: 0,
    rationale:
      'Telnet uses TCP 23 plaintext and must be replaced with SSH (TCP 22); SNMPv1/v2c transmit community strings in cleartext and must be upgraded to SNMPv3 with SHA auth + AES privacy.',
    examTip: 'Know exact port pairs cold before sitting for N10-009.',
  },
  {
    id: 'q-cysa-1',
    trackId: 'cysa-plus',
    domainCode: '2.0',
    questionType: 'pbq-scenario',
    prompt:
      'A vulnerability management team reviews two findings on Monday morning: (A) CVSS 9.8 RCE in a sandboxed internal lab server disconnected from production/internet; (B) CVSS 8.1 auth-bypass with a public CISA KEV exploit actively abused on the internet-facing SSO portal. Which should be patched FIRST?',
    options: [
      'Finding A solely because 9.8 > 8.1 mathematically',
      'Finding B because active exploitation (KEV) + internet exposure outweigh raw static CVSS score',
      'Wait for the quarterly maintenance window for both',
      'Run an unauthenticated banner scan to re-score both',
    ],
    correctIndex: 1,
    rationale:
      'CySA+ CS0-003 requires contextual prioritization combining threat intelligence (KEV / active exploitability), internet exposure, and asset criticality.',
    examTip: 'Active exploit on internet perimeter > higher CVSS inside isolated/low-criticality subnet.',
  },
  {
    id: 'q-cysa-2',
    trackId: 'cysa-plus',
    domainCode: '1.0',
    questionType: 'multiple-choice',
    prompt:
      'While reviewing DNS query logs, a CySA+ analyst sees hundreds of NXDOMAIN requests to `a8f3e9c1b02d7441.upd.bad-example.net` every 6 seconds from one endpoint. What threat behavior does this strongly indicate?',
    options: [
      'Normal Windows Update CDN caching',
      'DNS tunneling / Domain Generation Algorithm (DGA) C2 beaconing',
      'ARP cache poisoning on Layer 2',
      'Valid OCSP certificate pinning',
    ],
    correctIndex: 1,
    rationale:
      'High-entropy random-looking subdomain labels querying at fixed intervals (low jitter) with high NXDOMAIN rates are classic signatures of DNS exfiltration tunneling or DGA malware.',
    examTip: 'High subdomain Shannon entropy + periodic interval = DNS tunnel / DGA C2.',
  },
  {
    id: 'q-cysa-3',
    trackId: 'cysa-plus',
    domainCode: '2.0',
    questionType: 'multiple-choice',
    prompt:
      'A vulnerability scanner flags OpenSSH 8.2p1 on Ubuntu 20.04 LTS, even though Canonical already applied security backports (`1:8.2p1-4ubuntu0.11`). Why did the external unauthenticated scan produce a false positive?',
    options: [
      'TCP port 22 was closed instead of filtered',
      'The scanner relied on the remote SSH version banner rather than running a credentialed local package check',
      'Ubuntu 20.04 disables SSH authentication',
      'ICMP Echo was disabled on the firewall',
    ],
    correctIndex: 1,
    rationale:
      'Linux distributions keep the upstream software version string fixed and backport security fixes. Only credentialed scans inspecting dpkg/rpm package versions see patched backports accurately.',
    examTip: 'Unauthenticated banner-based scans cause false positives on enterprise Linux backports.',
  },
  {
    id: 'q-gosi-1',
    trackId: 'giac-gosi',
    domainCode: '2.0',
    questionType: 'multiple-choice',
    prompt:
      'An OSINT analyst needs to discover forgotten staging subdomains for `targetcorp.example` WITHOUT sending DNS brute-force packets or contacting the target web servers. Which source is strictly passive and highest yield?',
    options: [
      'Certificate Transparency logs (crt.sh) + public passive DNS archives',
      'Gobuster DNS wordlist brute force against the target primary NS',
      'Nmap TCP SYN scan (`-sS`) across the entire ASN',
      'Sending test emails to guessed employee addresses',
    ],
    correctIndex: 0,
    rationale:
      'Certificate Transparency logs record every publicly trusted TLS certificate SAN issued by CAs and can be queried completely offline/third-party without alerting target systems.',
    examTip: 'Passive OSINT = third-party public registries & mirrors; DNS brute forcing is active!',
  },
  {
    id: 'q-gosi-2',
    trackId: 'giac-gosi',
    domainCode: '2.0',
    questionType: 'pbq-scenario',
    prompt:
      'Evaluating `example.org` email posture returns `TXT "v=spf1 include:_spf.google.com ~all"` and `_dmarc.example.org TXT "v=DMARC1; p=none; rua=mailto:sec@example.org"`. How should the investigator report its anti-spoofing strength?',
    options: [
      'Spoofed messages are automatically rejected at receiving gateways',
      'Monitor-only mode (`p=none`) + SoftFail SPF (`~all`): DMARC reports are collected but forged emails are still delivered',
      'SPF exceeded the 10-DNS-lookup limit',
      'DKIM signatures are forced on every outbound relay',
    ],
    correctIndex: 1,
    rationale:
      '`p=none` only sends aggregate (`rua`) reports without blocking or quarantining forged mail; true enforcement requires `p=quarantine` or `p=reject` along with aligned SPF/DKIM.',
    examTip: 'Look immediately at DMARC `p=` tag: `none` = monitor only, `quarantine` = spam folder, `reject` = drop.',
  },
  {
    id: 'q-gosi-3',
    trackId: 'giac-gosi',
    domainCode: '5.0',
    questionType: 'multiple-choice',
    prompt:
      'While triaging passive Wi-Fi probe requests, you observe client MAC `5E:91:22:04:AA:19`. Why does OUI vendor lookup fail to identify a hardware manufacturer?',
    options: [
      'Bit 1 of the first octet (`E` = `1110` binary) is set to 1, marking a Locally Administered / privacy-randomized MAC',
      'Only 5 octets are transmitted in 802.11 probes',
      'Bit 0 multicast flag is set on client frames',
      'The adapter must be a Raspberry Pi 5',
    ],
    correctIndex: 0,
    rationale:
      'Hex digits ending in `2, 6, A, E` for the second nibble (`U/L` bit = 1) indicate a locally administered/randomized MAC address rather than a burned-in IEEE OUI.',
    examTip: 'Check the 2nd hex character: 2, 6, A, or E means Randomized / Locally Administered.',
  },
  {
    id: 'q-gosi-4',
    trackId: 'giac-gosi',
    domainCode: '3.0',
    questionType: 'multiple-choice',
    prompt:
      'Which Google search operator query targets PDF or spreadsheet reports hosted anywhere on `agency.example` EXCEPT `www.agency.example`?',
    options: [
      'site:agency.example -site:www.agency.example (filetype:pdf OR filetype:xlsx)',
      'inurl:agency.example !www filetype:pdf,xlsx',
      'host:agency.example exclude:www ext:doc',
      'url:agency.example NOT:www ext:pdf',
    ],
    correctIndex: 0,
    rationale:
      'Google search syntax uses `site:` with `-site:` negation, uppercase `OR`, and `filetype:` (no spaces after the colon).',
    examTip: 'Remember: NO space after operator colons (`site:x`, NOT `site: x`), and uppercase `OR`.',
  },
  {
    id: 'q-pt-1',
    trackId: 'pentest-plus',
    domainCode: '2.0',
    questionType: 'multiple-choice',
    prompt:
      'A penetration tester runs `nmap -sS -Pn -p 22,80,443 203.0.113.50` and sees `22/tcp filtered`, `80/tcp closed`, `443/tcp open`. What does `80/tcp closed` prove?',
    options: [
      'Port 80 is dropped silently by a stateful firewall',
      'The target host is reachable and actively responded with a TCP RST packet on port 80',
      'HTTPS TLS 1.3 is running on port 80',
      'Host discovery failed because `-Pn` was omitted',
    ],
    correctIndex: 1,
    rationale:
      'Unlike `filtered` (dropped packets / no reply), a `closed` state proves the packet reached the target IP stack and received an explicit TCP RST because no socket is listening.',
    examTip: 'Closed = host replied with RST (host alive); Filtered = blocked / timed out.',
  },
  {
    id: 'q-pt-2',
    trackId: 'pentest-plus',
    domainCode: '1.0',
    questionType: 'pbq-scenario',
    prompt:
      'During an authorized internal pentest, the operator discovers a live unfamiliar `meterpreter.exe` binary and an active external C2 connection on the client ERP server. What MUST the operator do immediately?',
    options: [
      'Delete the malware silently and finish scanning the subnet',
      'Pause active testing on that system and notify the client primary/emergency escalation contact immediately',
      'Wait until the final executive report presentation two weeks later',
      'Reverse-connect to the external C2 server to find out who owns it',
    ],
    correctIndex: 1,
    rationale:
      'Discovering indicators of a real pre-existing breach requires immediate notification per Rules of Engagement so the client IR team can preserve evidence and respond—never delete client malware or hack back.',
    examTip: 'Discovering an active real attacker during a pentest = Stop & escalate immediately!',
  },
];

export function computeCourseProgress(
  course: OsintCertificationCourse,
  completedModuleIds: readonly string[]
): {
  completedCount: number;
  totalCount: number;
  percent: number;
  totalMinutes: number;
} {
  const doneSet = new Set(completedModuleIds);
  const completedCount = course.modules.filter((m) => doneSet.has(m.id)).length;
  const totalCount = course.modules.length;
  const percent = totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;
  const totalMinutes = course.modules.reduce((sum, m) => sum + m.estimatedMinutes, 0);
  return { completedCount, totalCount, percent, totalMinutes };
}

export function gradeCertificationQuiz(
  questions: readonly CertPracticeQuestion[],
  selectedAnswers: Readonly<Record<string, number>>
): {
  total: number;
  answeredCount: number;
  correctCount: number;
  percentScore: number;
  passed: boolean;
  domainStats: Array<{ domainCode: string; correct: number; total: number; percent: number }>;
} {
  const total = questions.length;
  let answeredCount = 0;
  let correctCount = 0;
  const byDomain = new Map<string, { correct: number; total: number }>();

  for (const q of questions) {
    const stat = byDomain.get(q.domainCode) ?? { correct: 0, total: 0 };
    stat.total += 1;
    const chosen = selectedAnswers[q.id];
    if (typeof chosen === 'number' && Number.isInteger(chosen)) {
      answeredCount += 1;
      if (chosen === q.correctIndex) {
        correctCount += 1;
        stat.correct += 1;
      }
    }
    byDomain.set(q.domainCode, stat);
  }

  const percentScore = total > 0 ? Math.round((correctCount / total) * 100) : 0;
  const domainStats = Array.from(byDomain.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([domainCode, s]) => ({
      domainCode,
      correct: s.correct,
      total: s.total,
      percent: s.total > 0 ? Math.round((s.correct / s.total) * 100) : 0,
    }));

  return {
    total,
    answeredCount,
    correctCount,
    percentScore,
    passed: percentScore >= 78 && total > 0,
    domainStats,
  };
}

function uint32ToIpv4(num: number): string {
  const n = num >>> 0;
  return `${(n >>> 24) & 0xff}.${(n >>> 16) & 0xff}.${(n >>> 8) & 0xff}.${n & 0xff}`;
}

export function calculateIpv4CidrInfo(rawInput: string): Ipv4CidrCalculation | Ipv4CidrError {
  const trimmed = String(rawInput || '').trim();
  const match = trimmed.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/);
  if (!match) {
    return {
      ok: false,
      error: 'Enter IPv4 CIDR notation such as 192.168.40.10/27 or 10.20.0.1/22.',
    };
  }
  const octets = match.slice(1, 5).map(Number);
  const prefix = Number(match[5]);
  if (octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
    return { ok: false, error: 'Each IPv4 octet must be between 0 and 255.' };
  }
  if (!Number.isInteger(prefix) || prefix < 0 || prefix > 32) {
    return { ok: false, error: 'CIDR prefix must be between /0 and /32.' };
  }

  const ipInt =
    (((octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3]) >>> 0);
  const maskInt = prefix === 0 ? 0 : (0xffffffff << (32 - prefix)) >>> 0;
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;
  const totalAddresses = Math.pow(2, 32 - prefix);

  let usableHosts = 0;
  let firstUsableHost = uint32ToIpv4(networkInt);
  let lastUsableHost = uint32ToIpv4(broadcastInt);
  if (prefix === 32) {
    usableHosts = 1;
  } else if (prefix === 31) {
    usableHosts = 2; // RFC 3021 point-to-point
  } else {
    usableHosts = Math.max(0, totalAddresses - 2);
    firstUsableHost = uint32ToIpv4((networkInt + 1) >>> 0);
    lastUsableHost = uint32ToIpv4((broadcastInt - 1) >>> 0);
  }

  const [a, b] = octets;
  const isPrivate =
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168);

  const addressClassNote =
    a === 127
      ? 'Loopback (127.0.0.0/8)'
      : a === 169 && b === 254
        ? 'APIPA Link-Local (169.254.0.0/16 — Check DHCP)'
        : isPrivate
          ? 'RFC 1918 Private IPv4'
          : a >= 224
            ? 'Multicast / Experimental (Class D/E)'
            : 'Public Routable IPv4';

  return {
    ok: true,
    input: trimmed,
    ip: octets.join('.'),
    cidrPrefix: prefix,
    subnetMask: uint32ToIpv4(maskInt),
    wildcardMask: uint32ToIpv4(wildcardInt),
    networkAddress: uint32ToIpv4(networkInt),
    broadcastAddress: uint32ToIpv4(broadcastInt),
    firstUsableHost,
    lastUsableHost,
    totalAddresses,
    usableHosts,
    addressClassNote,
    isPrivate,
  };
}

export function selectLabCommandForDistro(
  lab: OsintCourseModule['cliLab'],
  distro: TargetOsDistro
): { shellLabel: string; command: string } {
  if (distro === 'windows') {
    return { shellLabel: 'Windows PowerShell', command: lab.powershellCommand };
  }
  if (distro === 'macos') {
    return { shellLabel: 'macOS Zsh / Bash', command: lab.macosCommand };
  }
  return { shellLabel: 'Kali / Parrot / Linux Bash', command: lab.bashCommand };
}

export function buildStudyGuideExportText(
  course: OsintCertificationCourse,
  completedModuleIds: readonly string[],
  distro: TargetOsDistro
): string {
  const doneSet = new Set(completedModuleIds);
  const progress = computeCourseProgress(course, completedModuleIds);
  const lines: string[] = [
    `# ${course.title}`,
    `Provider: ${course.provider} | Exam Code: ${course.examCode}`,
    `Passing Score: ${course.passingScore} | Length: ${course.questionCount} | Time: ${course.durationMinutes} min`,
    `Progress: ${progress.completedCount}/${progress.totalCount} modules (${progress.percent}%)`,
    '',
    '## Exam Domains & Weightings',
    ...course.domains.map((d) => `- Domain ${d.code}: ${d.title} (${d.weightPct}%)`),
    '',
  ];

  for (const mod of course.modules) {
    lines.push(
      `---`,
      `## ${mod.title} [${doneSet.has(mod.id) ? 'COMPLETED' : 'PENDING'}]`,
      `Domain ${mod.domainCode} | Est. ${mod.estimatedMinutes} min`,
      '',
      mod.summary,
      '',
      '### Objectives',
      ...mod.objectives.map((o) => `- ${o}`),
      ''
    );
    for (const sec of mod.sections) {
      lines.push(`### ${sec.heading}`, ...sec.body, '');
    }
    if (mod.referenceTable) {
      lines.push(
        `### ${mod.referenceTable.title}`,
        `| ${mod.referenceTable.headers.join(' | ')} |`,
        `| --- | --- | --- |`,
        ...mod.referenceTable.rows.map((r) => `| ${r.col1} | ${r.col2} | ${r.col3} |`),
        ''
      );
    }
    const cli = selectLabCommandForDistro(mod.cliLab, distro);
    lines.push(
      `### Lab (${cli.shellLabel}): ${mod.cliLab.title}`,
      '```',
      cli.command,
      '```',
      `Expected: ${mod.cliLab.expectedObservation}`,
      '',
      `> ${mod.examTrapWarning}`,
      ''
    );
  }

  return lines.join('\n');
}
