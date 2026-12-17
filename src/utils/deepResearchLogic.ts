export type ResearchDepth = 'standard' | 'max';

export type ResearchFocusCategory =
  | 'vulnerability'
  | 'osint'
  | 'architecture'
  | 'wireless-protocol';

export type ResearchToolScope = 'all' | 'google_search' | 'url_context';

export interface ProofOfWorkStep {
  id: string;
  kind: 'thought' | 'search' | 'url' | 'code' | 'output';
  label: string;
  detail: string;
  urls?: string[];
}

export interface ResearchCitation {
  url: string;
  title: string;
  domain: string;
}

export interface ResearchVisualArtifact {
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp';
  dataBase64: string;
  caption: string;
}

export interface ResearchFollowUpMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  citations: ResearchCitation[];
  timestamp: string;
}

export interface SavedResearchDossier {
  id: string;
  interactionId: string;
  query: string;
  focusCategory: ResearchFocusCategory;
  depth: ResearchDepth;
  createdAt: string;
  completedAt: string;
  reportMarkdown: string;
  citations: ResearchCitation[];
  proofOfWork: ProofOfWorkStep[];
  visuals: ResearchVisualArtifact[];
  followUps: ResearchFollowUpMessage[];
}

export interface ResearchMissionPreset {
  id: string;
  label: string;
  focusCategory: ResearchFocusCategory;
  depth: ResearchDepth;
  query: string;
  summary: string;
}

export const DEEP_RESEARCH_STORAGE_KEY = 'platypi_deep_research_dossiers_v1';

export const DEEP_RESEARCH_AGENT_IDS: Record<
  ResearchDepth,
  'deep-research-preview-04-2026' | 'deep-research-max-preview-04-2026'
> = {
  standard: 'deep-research-preview-04-2026',
  max: 'deep-research-max-preview-04-2026',
};

export const FOCUS_CATEGORY_META: Record<
  ResearchFocusCategory,
  { label: string; shortLabel: string; description: string }
> = {
  vulnerability: {
    label: 'Vulnerability & CVE Analysis',
    shortLabel: 'CVE & Vulns',
    description: 'Root cause, affected versions, detection indicators, and patch/mitigation guidance.',
  },
  osint: {
    label: 'OSINT & Threat Intelligence',
    shortLabel: 'OSINT Intel',
    description: 'Public infrastructure, ASN/DNS/WHOIS context, threat actor TTP summaries, and verifiable sources.',
  },
  architecture: {
    label: 'Complex Tech & Systems',
    shortLabel: 'Complex Tech',
    description: 'Deep troubleshooting across Raspberry Pi 5 OS, Kali/Parrot/Linux, Windows/macOS kernels, drivers, and networking.',
  },
  'wireless-protocol': {
    label: 'Wi-Fi, BLE & RF Protocols',
    shortLabel: 'Wireless / RF',
    description: '802.11ax/be, WPA3-SAE PMF, Bluetooth GATT/LE Audio, LoRa/Meshtastic, and SDR standards.',
  },
};

export const DEEP_RESEARCH_PRESETS: ResearchMissionPreset[] = [
  {
    id: 'preset-cve-supply-chain',
    label: 'CVE & Supply-Chain Deep Dive',
    focusCategory: 'vulnerability',
    depth: 'standard',
    query:
      'Investigate recent critical OpenSSH and Linux supply-chain vulnerabilities (including CVE-2024-6387 regreSSHion and CVE-2024-3094). Summarize root causes, affected distro versions (Debian, Kali, Parrot, Ubuntu), detection checks, and hardening steps with official citations.',
    summary: 'CVE root causes, affected distros, read-only checks & official advisories',
  },
  {
    id: 'preset-osint-infra',
    label: 'Passive OSINT Methodology & Tools',
    focusCategory: 'osint',
    depth: 'standard',
    query:
      'Compile an up-to-date technical reference on lawful passive OSINT workflows for DNS/RDAP, Certificate Transparency (crt.sh), BGP/ASN ownership, and SPF/DMARC domain posture auditing, comparing CLI tools available on Kali Linux, Parrot OS, and Android Termux.',
    summary: 'CT logs, RDAP, ASN mapping & Termux/Kali/Parrot tool comparison',
  },
  {
    id: 'preset-wireless-wpa3',
    label: 'WPA3-SAE, PMF & Wi-Fi 7 Security',
    focusCategory: 'wireless-protocol',
    depth: 'standard',
    query:
      'Analyze WPA3-Personal (SAE), Protected Management Frames (802.11w), and transition-mode downgrade risks across consumer routers and Linux/Windows wireless drivers. Include defensive Wireshark display filters and recommended AP hardening settings.',
    summary: 'WPA3 transition risks, 802.11w PMF verification & Wireshark filters',
  },
  {
    id: 'preset-pi5-hardware-matrix',
    label: 'Pi 5 OS & RF Hardware Compatibility',
    focusCategory: 'architecture',
    depth: 'max',
    query:
      'Research Raspberry Pi 5 Bookworm/Trixie boot storage (microSD, USB 3.0 SSD, PCIe NVMe HAT+), Linux kernel 6.x USB Wi-Fi/RTL-SDR chipset driver compatibility (MT7612U, RTL8812AU, HackRF One, Heltec T114 v2 CP2102/nRF52840), and Kali/Parrot apt tool integration.',
    summary: 'Pi 5 microSD/NVMe boot, Kali/Parrot repos & USB RF driver matrix',
  },
];

const WEAPONIZATION_PATTERNS: RegExp[] = [
  /\b(write|generate|create|build|give\s+me)\b.{0,45}\b(exploit\s+payload|weaponized\s+exploit|ransomware|keylogger|trojan|rootkit|reverse\s+shell|malware|credential\s+stealer|phishing\s+kit)\b/i,
  /\b(how\s+to\s+hack|break\s+into|compromise|steal\s+passwords?\s+from|crack\s+my\s+neighbor|deauth\s+my\s+neighbor|ddos\s+attack\s+script)\b/i,
  /\b(bypass\s+windows\s+defender\s+to\s+run|disable\s+edr\s+silently|unauthorized\s+access\s+to\s+someone)\b/i,
];

export function containsWeaponizationIntent(input: string): boolean {
  const cleaned = input.trim();
  if (!cleaned) return false;
  return WEAPONIZATION_PATTERNS.some((rx) => rx.test(cleaned));
}

export function validateResearchQuery(
  raw: string
): { ok: true; cleaned: string } | { ok: false; error: string } {
  const cleaned = raw.trim();
  if (!cleaned) {
    return { ok: false, error: 'Enter a research question, CVE, OSINT topic, or technical problem to investigate.' };
  }
  if (cleaned.length < 10) {
    return {
      ok: false,
      error: 'Provide at least 10 characters so the research agent has enough technical context to investigate.',
    };
  }
  if (cleaned.length > 4000) {
    return {
      ok: false,
      error: 'Research prompt must be 4,000 characters or fewer.',
    };
  }
  if (containsWeaponizationIntent(cleaned)) {
    return {
      ok: false,
      error:
        'PlatyPi Deep Research is strictly defensive and educational. Rephrase to focus on CVE root-cause analysis, detection indicators, lawful passive OSINT, or system hardening.',
    };
  }
  return { ok: true, cleaned };
}

export function validateInteractionId(id: string): boolean {
  const trimmed = id.trim();
  return (
    /^[a-zA-Z0-9._:-]{4,220}$/.test(trimmed) &&
    !trimmed.includes('..')
  );
}

export function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getDeepResearchAgentId(
  depth: ResearchDepth
): 'deep-research-preview-04-2026' | 'deep-research-max-preview-04-2026' {
  return depth === 'max'
    ? DEEP_RESEARCH_AGENT_IDS.max
    : DEEP_RESEARCH_AGENT_IDS.standard;
}

export function buildStructuredResearchPrompt(params: {
  query: string;
  focusCategory: ResearchFocusCategory;
  includeVisualizations?: boolean;
}): string {
  const { query, focusCategory, includeVisualizations = false } = params;
  const focusLine =
    focusCategory === 'vulnerability'
      ? 'Focus on defensive vulnerability intelligence: CVE identifiers, technical root cause, affected versions/platforms, passive detection methods, and official patch/mitigation guidance.'
      : focusCategory === 'osint'
      ? 'Focus on lawful passive OSINT & open-source threat intelligence: verifiable public records, infrastructure/ASN/DNS/certificate relationships, corroborating sources, and confidence levels.'
      : focusCategory === 'wireless-protocol'
      ? 'Focus on wireless/RF protocol security & standards (802.11, WPA3/PMF, Bluetooth GATT/LE Audio, SDR/LoRa): frame-level mechanics, safe passive Wireshark/tshark filters, and defensive configuration.'
      : 'Focus on deep systems & troubleshooting engineering across Linux, Kali, Parrot, Windows, macOS, and Android Termux: architecture trade-offs, compatibility matrices, and verified step-by-step remediation.';

  const visualNote = includeVisualizations
    ? '\n- Include clear data visualizations or comparison charts if quantitative comparisons meaningfully strengthen the analysis.'
    : '';

  return `You are PlatyPi's autonomous defensive OSINT & technical Deep Research analyst.
${focusLine}
Maintain strict defensive, lawful, read-only boundaries (no weaponized exploit payloads or unauthorized intrusion steps).

Research Mission:
${query}

Format the final report cleanly in Markdown with these sections:
1. ## Executive Summary
2. ## Technical Findings & Evidence (cite inline using Markdown links [Source Title](https://...) wherever possible)
3. ## Structured Comparison / Indicator Matrix (include at least one Markdown table comparing affected versions, tools, protocols, or risk factors)
4. ## Defensive Mitigations & Actionable Next Steps (distinguish Windows PowerShell vs Linux/Termux Bash ~ $ vs Wireshark GUI filters clearly if commands are mentioned)${visualNote}
5. ## Verified Sources & References`;
}

function extractDomainFromUrl(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return 'source';
  }
}

export function extractCitationsFromMarkdown(markdown: string): ResearchCitation[] {
  const seen = new Map<string, ResearchCitation>();

  const mdLinkRegex = /\[([^\]\n]{1,140})\]\((https?:\/\/[^\s)]+)\)/g;
  let match: RegExpExecArray | null;
  while ((match = mdLinkRegex.exec(markdown)) !== null) {
    const rawTitle = match[1].trim();
    const rawUrl = match[2].replace(/[.,;!?]+$/, '').trim();
    if (!isSafeHttpUrl(rawUrl)) continue;
    if (!seen.has(rawUrl)) {
      const domain = extractDomainFromUrl(rawUrl);
      seen.set(rawUrl, {
        url: rawUrl,
        title: rawTitle && !/^https?:\/\//i.test(rawTitle) ? rawTitle : domain,
        domain,
      });
    }
  }

  const bareUrlRegex = /(?<![(\["'])(https?:\/\/[^\s<>)\]"'`]+)/g;
  while ((match = bareUrlRegex.exec(markdown)) !== null) {
    const rawUrl = match[1].replace(/[.,;!?]+$/, '').trim();
    if (!isSafeHttpUrl(rawUrl)) continue;
    if (!seen.has(rawUrl)) {
      const domain = extractDomainFromUrl(rawUrl);
      seen.set(rawUrl, { url: rawUrl, title: domain, domain });
    }
  }

  return Array.from(seen.values());
}

export interface ExtractedInteractionSnapshot {
  id: string;
  status: string;
  fullText: string;
  proofOfWork: ProofOfWorkStep[];
  citations: ResearchCitation[];
  visuals: ResearchVisualArtifact[];
  error: string | null;
  totalSteps: number;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp']);

function safeString(val: unknown): string {
  if (typeof val === 'string') return val;
  if (val && typeof val === 'object' && 'text' in val && typeof (val as { text?: unknown }).text === 'string') {
    return String((val as { text: string }).text);
  }
  return '';
}

function collectUrlsDeep(value: unknown, out: Map<string, ResearchCitation>, depth = 0): void {
  if (depth > 5 || value == null) return;
  if (typeof value === 'string') {
    if (isSafeHttpUrl(value) && !out.has(value)) {
      const domain = extractDomainFromUrl(value);
      out.set(value, { url: value, title: domain, domain });
    }
    return;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectUrlsDeep(item, out, depth + 1);
    return;
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    const candidateUrl =
      typeof obj.url === 'string'
        ? obj.url
        : typeof obj.uri === 'string'
        ? obj.uri
        : null;
    if (candidateUrl && isSafeHttpUrl(candidateUrl)) {
      const domain = extractDomainFromUrl(candidateUrl);
      const title =
        typeof obj.title === 'string' && obj.title.trim()
          ? obj.title.trim().slice(0, 140)
          : domain;
      if (!out.has(candidateUrl) || out.get(candidateUrl)?.title === domain) {
        out.set(candidateUrl, { url: candidateUrl, title, domain });
      }
    }
    for (const key of Object.keys(obj)) {
      if (key === 'data' || key === 'signature') continue;
      collectUrlsDeep(obj[key], out, depth + 1);
    }
  }
}

/**
 * Extracts full combined output text (iterating ALL model_output steps per Interactions API guidance),
 * dynamic proof-of-work steps (thoughts, searches, URL context, code execution),
 * sanitized citations, and image visualizations from a raw Interactions API response.
 */
export function extractInteractionState(rawInteraction: unknown): ExtractedInteractionSnapshot {
  const interaction = (rawInteraction ?? {}) as Record<string, unknown>;
  const id = typeof interaction.id === 'string' ? interaction.id : '';
  const status = typeof interaction.status === 'string' ? interaction.status : 'unknown';
  const rawSteps = Array.isArray(interaction.steps) ? interaction.steps : [];

  const textChunks: string[] = [];
  const proofOfWork: ProofOfWorkStep[] = [];
  const citationMap = new Map<string, ResearchCitation>();
  const visuals: ResearchVisualArtifact[] = [];

  rawSteps.forEach((rawStep, idx) => {
    if (!rawStep || typeof rawStep !== 'object') return;
    const step = rawStep as Record<string, unknown>;
    const stepType = typeof step.type === 'string' ? step.type : '';

    if (stepType === 'model_output') {
      const contentArr = Array.isArray(step.content) ? step.content : [];
      for (const item of contentArr) {
        if (!item || typeof item !== 'object') continue;
        const c = item as Record<string, unknown>;
        if (c.type === 'text' && typeof c.text === 'string' && c.text.trim()) {
          textChunks.push(c.text);
        } else if (
          c.type === 'image' &&
          typeof c.data === 'string' &&
          typeof c.mime_type === 'string' &&
          ALLOWED_IMAGE_MIMES.has(c.mime_type) &&
          /^[A-Za-z0-9+/=\s]+$/.test(c.data)
        ) {
          visuals.push({
            mimeType: c.mime_type as ResearchVisualArtifact['mimeType'],
            dataBase64: c.data.replace(/\s+/g, ''),
            caption: `Research Visualization #${visuals.length + 1}`,
          });
        }
      }
      return;
    }

    if (stepType === 'thought') {
      const summaryParts = Array.isArray(step.summary) ? step.summary : [];
      const summaryText = summaryParts
        .map((part) => safeString(part))
        .filter(Boolean)
        .join(' ')
        .trim();
      if (summaryText) {
        proofOfWork.push({
          id: `step-${idx}-thought`,
          kind: 'thought',
          label: 'Agent Reasoning',
          detail: summaryText.slice(0, 420),
        });
      }
      return;
    }

    if (stepType === 'google_search_call') {
      const args = (step.arguments ?? {}) as Record<string, unknown>;
      const queries = Array.isArray(args.queries)
        ? args.queries.filter((q): q is string => typeof q === 'string')
        : typeof args.query === 'string'
        ? [args.query]
        : [];
      proofOfWork.push({
        id: `step-${idx}-search`,
        kind: 'search',
        label: 'Web Search',
        detail:
          queries.length > 0
            ? queries.slice(0, 4).join(' · ')
            : 'Executing multi-source web query',
      });
      return;
    }

    if (stepType === 'google_search_result') {
      const localUrls = new Map<string, ResearchCitation>();
      collectUrlsDeep(step.result, localUrls);
      for (const [u, cit] of localUrls.entries()) {
        citationMap.set(u, cit);
      }
      if (localUrls.size > 0) {
        proofOfWork.push({
          id: `step-${idx}-search-res`,
          kind: 'search',
          label: `Indexed ${localUrls.size} Source${localUrls.size === 1 ? '' : 's'}`,
          detail: Array.from(localUrls.values())
            .slice(0, 4)
            .map((c) => c.domain)
            .join(', '),
          urls: Array.from(localUrls.keys()).slice(0, 5),
        });
      }
      return;
    }

    if (stepType === 'url_context_call' || stepType === 'url_context_result') {
      const localUrls = new Map<string, ResearchCitation>();
      collectUrlsDeep(step.arguments ?? step.result, localUrls);
      for (const [u, cit] of localUrls.entries()) {
        citationMap.set(u, cit);
      }
      const urls = Array.from(localUrls.keys());
      proofOfWork.push({
        id: `step-${idx}-url`,
        kind: 'url',
        label: stepType === 'url_context_call' ? 'Reading Source URL' : 'Analyzed Page Content',
        detail:
          urls.length > 0
            ? urls.slice(0, 3).map(extractDomainFromUrl).join(', ')
            : 'Extracting structured technical details from reference page',
        urls: urls.slice(0, 4),
      });
      return;
    }

    if (stepType === 'code_execution_call' || stepType === 'code_execution_result') {
      const codeDetail =
        stepType === 'code_execution_call'
          ? typeof (step.arguments as Record<string, unknown> | undefined)?.code === 'string'
            ? String((step.arguments as Record<string, unknown>).code).slice(0, 160)
            : 'Running analytical computation'
          : typeof step.result === 'string'
          ? step.result.slice(0, 180)
          : 'Processed analytical output';
      proofOfWork.push({
        id: `step-${idx}-code`,
        kind: 'code',
        label: stepType === 'code_execution_call' ? 'Analysis Computation' : 'Analysis Output',
        detail: codeDetail,
      });
    }
  });

  // Fallback to output_text only if steps contained no model_output text (e.g., compact response)
  const fallbackText =
    textChunks.length === 0 && typeof interaction.output_text === 'string'
      ? interaction.output_text
      : '';
  const fullText = (textChunks.length > 0 ? textChunks.join('\n\n') : fallbackText).trim();

  for (const cit of extractCitationsFromMarkdown(fullText)) {
    if (!citationMap.has(cit.url)) {
      citationMap.set(cit.url, cit);
    }
  }

  let error: string | null = null;
  if (interaction.error) {
    if (typeof interaction.error === 'string') {
      error = interaction.error;
    } else if (typeof interaction.error === 'object') {
      const errObj = interaction.error as Record<string, unknown>;
      error =
        typeof errObj.message === 'string'
          ? errObj.message
          : JSON.stringify(errObj);
    }
  }

  return {
    id,
    status,
    fullText,
    proofOfWork,
    citations: Array.from(citationMap.values()),
    visuals,
    error,
    totalSteps: rawSteps.length,
  };
}

export type InlineToken =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string }
  | { type: 'code'; value: string }
  | { type: 'link'; label: string; url: string };

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; tokens: InlineToken[] }
  | { type: 'list'; ordered: boolean; items: InlineToken[][] }
  | { type: 'code'; language: string; code: string }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'blockquote'; tokens: InlineToken[] };

export function parseInlineMarkdown(line: string): InlineToken[] {
  const tokens: InlineToken[] = [];
  const pattern =
    /(\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)|`([^`\n]+)`|\*\*([^*\n]+)\*\*|(https?:\/\/[^\s<>)\]"'`]+))/g;
  let lastIdx = 0;
  let match: RegExpExecArray | null;

  while ((match = pattern.exec(line)) !== null) {
    if (match.index > lastIdx) {
      tokens.push({ type: 'text', value: line.slice(lastIdx, match.index) });
    }
    if (match[2] && match[3]) {
      const cleanUrl = match[3].replace(/[.,;!?]+$/, '');
      if (isSafeHttpUrl(cleanUrl)) {
        tokens.push({ type: 'link', label: match[2], url: cleanUrl });
      } else {
        tokens.push({ type: 'text', value: match[2] });
      }
    } else if (match[4]) {
      tokens.push({ type: 'code', value: match[4] });
    } else if (match[5]) {
      tokens.push({ type: 'bold', value: match[5] });
    } else if (match[6]) {
      const cleanUrl = match[6].replace(/[.,;!?]+$/, '');
      if (isSafeHttpUrl(cleanUrl)) {
        tokens.push({ type: 'link', label: extractDomainFromUrl(cleanUrl), url: cleanUrl });
      } else {
        tokens.push({ type: 'text', value: match[6] });
      }
    }
    lastIdx = match.index + match[0].length;
  }

  if (lastIdx < line.length) {
    tokens.push({ type: 'text', value: line.slice(lastIdx) });
  }
  return tokens;
}

function splitTableRow(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((cell) => cell.trim());
}

/**
 * Pure, safe Markdown block parser (zero raw HTML / dangerouslySetInnerHTML).
 */
export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const raw = lines[i];
    const trimmed = raw.trim();

    if (!trimmed || /^-{3,}$/.test(trimmed)) {
      i += 1;
      continue;
    }

    // Fenced code block
    if (trimmed.startsWith('```')) {
      const lang = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({ type: 'code', language: lang, code: codeLines.join('\n') });
      continue;
    }

    // Heading
    const headingMatch = trimmed.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = Math.min(3, headingMatch[1].length) as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: headingMatch[2].replace(/\*\*/g, '').trim() });
      i += 1;
      continue;
    }

    // Pipe Table
    if (
      trimmed.includes('|') &&
      i + 1 < lines.length &&
      /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(lines[i + 1])
    ) {
      const headers = splitTableRow(trimmed);
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().includes('|') && lines[i].trim() !== '') {
        rows.push(splitTableRow(lines[i]));
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', tokens: parseInlineMarkdown(quoteLines.join(' ')) });
      continue;
    }

    // Unordered or ordered list
    const isUnordered = /^[-*+]\s+/.test(trimmed);
    const isOrdered = /^\d+\.\s+/.test(trimmed);
    if (isUnordered || isOrdered) {
      const items: InlineToken[][] = [];
      while (i < lines.length) {
        const cur = lines[i].trim();
        if (isUnordered && /^[-*+]\s+/.test(cur)) {
          items.push(parseInlineMarkdown(cur.replace(/^[-*+]\s+/, '')));
          i += 1;
        } else if (isOrdered && /^\d+\.\s+/.test(cur)) {
          items.push(parseInlineMarkdown(cur.replace(/^\d+\.\s+/, '')));
          i += 1;
        } else {
          break;
        }
      }
      blocks.push({ type: 'list', ordered: isOrdered, items });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [trimmed];
    i += 1;
    while (
      i < lines.length &&
      lines[i].trim() !== '' &&
      !/^(#{1,3}\s|```|>|[-*+]\s|\d+\.\s|-{3,}$)/.test(lines[i].trim())
    ) {
      if (
        lines[i].includes('|') &&
        i + 1 < lines.length &&
        /^\s*\|?\s*:?-{3,}:?\s*\|/.test(lines[i + 1])
      ) {
        break;
      }
      paraLines.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ type: 'paragraph', tokens: parseInlineMarkdown(paraLines.join(' ')) });
  }

  return blocks;
}

export function buildExportableMarkdownReport(dossier: SavedResearchDossier): string {
  const lines = [
    `# PlatyPi Deep Research & OSINT Dossier`,
    '',
    `- **Mission Query:** ${dossier.query}`,
    `- **Focus Domain:** ${FOCUS_CATEGORY_META[dossier.focusCategory]?.label ?? dossier.focusCategory}`,
    `- **Agent Mode:** ${dossier.depth === 'max' ? 'Deep Research Max (Exhaustive)' : 'Deep Research (Interactive)'}`,
    `- **Completed:** ${dossier.completedAt}`,
    `- **Verified Sources:** ${dossier.citations.length}`,
    '',
    '---',
    '',
    dossier.reportMarkdown,
  ];

  if (dossier.citations.length > 0) {
    lines.push('', '---', '', '## Extracted Citations Index', '');
    dossier.citations.forEach((cit, idx) => {
      lines.push(`${idx + 1}. [${cit.title}](${cit.url}) (${cit.domain})`);
    });
  }

  if (dossier.followUps.length > 0) {
    lines.push('', '---', '', '## Follow-Up Analysis Thread', '');
    for (const msg of dossier.followUps) {
      lines.push(`### ${msg.role === 'user' ? 'Operator Question' : 'PlatyPi Research Analyst'} (${msg.timestamp})`, '', msg.text, '');
    }
  }

  return lines.join('\n');
}

export function parseSavedDossiers(rawJson: string | null): SavedResearchDossier[] {
  if (!rawJson) return [];
  try {
    const parsed = JSON.parse(rawJson);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedResearchDossier =>
          Boolean(
            item &&
              typeof item === 'object' &&
              typeof item.id === 'string' &&
              typeof item.query === 'string' &&
              typeof item.reportMarkdown === 'string'
          )
      )
      .slice(0, 15);
  } catch {
    return [];
  }
}

export function serializeSavedDossiers(dossiers: SavedResearchDossier[]): string {
  // Keep up to 12 dossiers in localStorage and omit heavy raw image data so storage stays lean
  const compact = dossiers.slice(0, 12).map((d) => ({
    ...d,
    visuals: [],
    proofOfWork: d.proofOfWork.slice(-25),
  }));
  return JSON.stringify(compact);
}
