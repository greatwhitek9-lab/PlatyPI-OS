export interface WordlistMetadata {
  id: string;
  name: string;
  category: 'Passwords' | 'Web Dirs' | 'Subdomains' | 'WPA/Wireless' | 'Tokens & API';
  filename: string;
  entryCount: number;
  sizeKb: number;
  description: string;
  sampleEntries: string[];
  fullContent: string[];
}

export const SEC_LISTS_DATABASE: WordlistMetadata[] = [
  {
    id: 'rockyou',
    name: 'rockyou.txt (Standard Pentest)',
    category: 'Passwords',
    filename: 'rockyou.txt',
    entryCount: 14832,
    sizeKb: 139.4,
    description: 'The legendary cybersecurity password dictionary compiled from breach data. Essential for Hashcat, John the Ripper, and Hydra audits.',
    sampleEntries: ['123456', 'password', '12345678', 'qwerty', '123456789', 'letmein', '12345', 'football', 'iloveyou', 'monkey'],
    fullContent: [
      '123456', 'password', '12345678', 'qwerty', '123456789', 'letmein', '12345', 'football', 'iloveyou', 'monkey',
      'dragon', 'baseball', 'abc123', 'shadow', 'master', 'michael', 'jessica', 'superman', 'trustno1', 'welcome',
      'ginger', 'buster', 'hockey', 'soccer', 'princess', 'ashley', 'jordan', 'angels', 'rachel', 'spiderman',
      'cheese', 'cookie', 'summer', 'robert', 'charlie', 'snoopy', 'killer', 'banana', 'matrix', 'tigers',
      'taylor', 'hannah', 'sunshine', 'bailey', 'anthony', 'joshua', 'andrew', 'daniel', 'thomas', 'gateway'
    ],
  },
  {
    id: 'common-pass',
    name: 'common.txt (Top 10k Passwords)',
    category: 'Passwords',
    filename: 'common.txt',
    entryCount: 1000,
    sizeKb: 8.2,
    description: 'Highly frequent default credentials and weak passwords found across enterprise and web applications.',
    sampleEntries: ['admin', 'root', 'administrator', 'user', 'test', 'guest', 'toor', 'oracle', 'postgres', 'ubuntu'],
    fullContent: [
      'admin', 'root', 'administrator', 'user', 'test', 'guest', 'toor', 'oracle', 'postgres', 'ubuntu',
      'password', '123456', 'secret', 'default', 'system', 'manager', 'operator', 'support', 'service', 'network',
      'security', 'firewall', 'router', 'switch', 'cisco', 'admin123', 'root123', 'pass1234', 'welcome1', 'changeme'
    ],
  },
  {
    id: 'passwords-top1000',
    name: 'passwords-top1000.txt',
    category: 'Passwords',
    filename: 'passwords-top1000.txt',
    entryCount: 1000,
    sizeKb: 7.5,
    description: 'Top 1,000 most commonly used enterprise passwords for rapid authentication fuzzing.',
    sampleEntries: ['000000', '111111', '123123', 'admin1', 'pass123', 'welcome', 'monkey1', 'dragon1', 'master1', 'shadow1'],
    fullContent: [
      '000000', '111111', '123123', 'admin1', 'pass123', 'welcome', 'monkey1', 'dragon1', 'master1', 'shadow1',
      'apple1', 'banana1', 'orange1', 'football1', 'baseball1', 'hockey1', 'basketball1', 'matrix1', 'superman1', 'batman1'
    ],
  },
  {
    id: 'fasttrack',
    name: 'fasttrack.txt (Metasploit Fasttrack)',
    category: 'Passwords',
    filename: 'fasttrack.txt',
    entryCount: 2310,
    sizeKb: 18.6,
    description: 'Targeted wordlist optimized by Metasploit for quick penetration testing against corporate networks.',
    sampleEntries: ['password', '123456', 'admin', 'welcome', 'letmein', 'changeme', 'secret', 'root', 'pass123', 'system'],
    fullContent: [
      'password', '123456', 'admin', 'welcome', 'letmein', 'changeme', 'secret', 'root', 'pass123', 'system',
      'manager', 'operator', 'support', 'service', 'network', 'security', 'firewall', 'router', 'switch', 'cisco'
    ],
  },
  {
    id: 'directory-small',
    name: 'directory-list-2.3-small.txt',
    category: 'Web Dirs',
    filename: 'directory-list-2.3-small.txt',
    entryCount: 87654,
    sizeKb: 842.1,
    description: 'Standard SecLists directory and file brute-forcing wordlist for Gobuster, Dirb, and ffuf discovery.',
    sampleEntries: ['admin', 'api', 'assets', 'backup', 'cgi-bin', 'css', 'dashboard', 'docs', 'download', 'files'],
    fullContent: [
      'admin', 'api', 'assets', 'backup', 'cgi-bin', 'css', 'dashboard', 'docs', 'download', 'files',
      'images', 'js', 'login', 'logout', 'media', 'portal', 'private', 'public', 'robots.txt', 'script',
      'search', 'server-status', 'settings', 'setup', 'signin', 'signup', 'sitemap.xml', 'static', 'status', 'test'
    ],
  },
  {
    id: 'subdomains-top5000',
    name: 'subdomains-top1million-5000.txt',
    category: 'Subdomains',
    filename: 'subdomains-top1million-5000.txt',
    entryCount: 5000,
    sizeKb: 46.8,
    description: 'Top 5,000 discovered subdomains for OSINT reconnaissance and DNS enumeration with Gobuster/Amass.',
    sampleEntries: ['www', 'mail', 'ftp', 'localhost', 'webmail', 'smtp', 'pop', 'ns1', 'webmaster', 'dns'],
    fullContent: [
      'www', 'mail', 'ftp', 'localhost', 'webmail', 'smtp', 'pop', 'ns1', 'webmaster', 'dns',
      'admin', 'portal', 'api', 'dev', 'staging', 'test', 'vpn', 'remote', 'support', 'help',
      'status', 'docs', 'secure', 'shop', 'store', 'auth', 'login', 'dashboard', 'cloud', 'metrics'
    ],
  },
  {
    id: 'jwt-secrets',
    name: 'jwt-secrets.txt (HS256 Brute)',
    category: 'Tokens & API',
    filename: 'jwt-secrets.txt',
    entryCount: 1420,
    sizeKb: 12.4,
    description: 'Common hardcoded JSON Web Token secrets and HMAC keys used for offline JWT signature forging audits.',
    sampleEntries: ['secret', 'password', '123456', 'jwt_secret', 'my_secret_key', 'super-secret', 'changeme', 'token', 'key', 'apiKey'],
    fullContent: [
      'secret', 'password', '123456', 'jwt_secret', 'my_secret_key', 'super-secret', 'changeme', 'token', 'key', 'apiKey',
      'development', 'production', 'staging', 'secret123', 'auth_secret', 'json_web_token', 'private_key', 'public_key'
    ],
  },
  {
    id: 'wifipass',
    name: 'wifipass.txt (WPA2 Handshake)',
    category: 'WPA/Wireless',
    filename: 'wifipass.txt',
    entryCount: 5400,
    sizeKb: 49.2,
    description: 'Common Wi-Fi router default passphrases and WPA/WPA2 pre-shared key dictionary for Aircrack-ng / Hashcat.',
    sampleEntries: ['wireless', 'wifipassword', 'router123', 'changeme', 'admin123', 'password123', 'linksys', 'netgear', 'dlink', 'broadband'],
    fullContent: [
      'wireless', 'wifipassword', 'router123', 'changeme', 'admin123', 'password123', 'linksys', 'netgear', 'dlink', 'broadband',
      'homewifi', 'office123', 'guestwifi', 'freewifi', 'connect123', 'internet', 'wifi2026', 'netgear123', 'linksys123'
    ],
  },
];

export function generateCustomWordlist(params: {
  baseWords: string[];
  appendNumbers: boolean;
  appendSpecial: boolean;
  leetSpeak: boolean;
  minLen: number;
}): string[] {
  const result = new Set<string>();
  const specials = ['!', '@', '#', '$', '123', '2026', '2025', ''];

  for (const word of params.baseWords) {
    const trimmed = word.trim();
    if (trimmed.length < params.minLen) continue;
    result.add(trimmed);

    if (params.appendNumbers) {
      result.add(`${trimmed}123`);
      result.add(`${trimmed}2026`);
      result.add(`${trimmed}1`);
    }

    if (params.appendSpecial) {
      for (const sp of specials) {
        if (sp) result.add(`${trimmed}${sp}`);
      }
    }

    if (params.leetSpeak) {
      const leeted = trimmed
        .replace(/e/gi, '3')
        .replace(/a/gi, '@')
        .replace(/i/gi, '1')
        .replace(/o/gi, '0')
        .replace(/s/gi, '$');
      result.add(leeted);
    }
  }

  return Array.from(result);
}
