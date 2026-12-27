import React, { useEffect, useMemo, useState } from 'react';
import {
  Activity,
  Check,
  CheckCircle2,
  Copy,
  Download,
  FileCode2,
  Globe,
  Loader2,
  Plus,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { downloadTextFile } from '../utils/browserDownload';
import type { BugBountyRecord } from '../utils/bugBountyEngine';
import {
  analyzeLiveHttpPosture,
  buildBugBountyRecordFromLiveFinding,
  buildHostTrendHistory,
  buildLiveHeaderEvidenceText,
  computeLivePostureDiff,
  exportLivePostureHtmlReport,
  exportLivePostureMarkdownReport,
  findPreviousReportForHost,
  LIVE_CHECK_HISTORY_STORAGE_KEY,
  type LivePostureFinding,
  type LivePostureReport,
  MAX_LIVE_CHECK_HISTORY,
  parseLiveCheckHistory,
  validateLiveTargetUrl,
} from '../utils/bugBountyLiveCheck';

interface BugBountyLiveCheckPanelProps {
  programName: string;
  defaultPlatform: BugBountyRecord['platform'];
  onLogRecords: (records: BugBountyRecord[]) => void;
  onOpenVault: () => void;
}

const GRADE_COLOR: Record<LivePostureReport['grade'], string> = {
  A: 'text-[#5EEAD4] border-[#0F766E] bg-[#0B1F1E]',
  B: 'text-[#86EFAC] border-[#166534] bg-[#0D2115]',
  C: 'text-[#FDE047] border-[#854D0E] bg-[#221A0A]',
  D: 'text-[#FDBA74] border-[#9A3412] bg-[#25140C]',
  F: 'text-[#FDA4AF] border-[#9F1239] bg-[#271018]',
};

const SEVERITY_TEXT: Record<string, string> = {
  Critical: 'text-[#FDA4AF]',
  High: 'text-[#FDBA74]',
  Medium: 'text-[#FDE047]',
  Low: 'text-[#5EEAD4]',
  Informational: 'text-[#94A3B8]',
};

export const BugBountyLiveCheckPanel: React.FC<BugBountyLiveCheckPanelProps> = ({
  programName,
  defaultPlatform,
  onLogRecords,
  onOpenVault,
}) => {
  const [targetUrl, setTargetUrl] = useState('');
  const [platform, setPlatform] = useState<BugBountyRecord['platform']>(defaultPlatform);
  const [checkSecurityTxt, setCheckSecurityTxt] = useState(true);
  const [authorizedConfirmed, setAuthorizedConfirmed] = useState(false);
  const [publishImmediately, setPublishImmediately] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [copiedEvidence, setCopiedEvidence] = useState(false);
  const [loggedFindingIds, setLoggedFindingIds] = useState<Record<string, boolean>>({});

  const [history, setHistory] = useState<LivePostureReport[]>(() => {
    try {
      return parseLiveCheckHistory(window.localStorage.getItem(LIVE_CHECK_HISTORY_STORAGE_KEY));
    } catch {
      return [];
    }
  });

  const [activeReport, setActiveReport] = useState<LivePostureReport | null>(
    () => history[0] ?? null
  );
  const [showDiffDetails, setShowDiffDetails] = useState(false);

  const previousForHost = useMemo(
    () => (activeReport ? findPreviousReportForHost(history, activeReport) : null),
    [history, activeReport]
  );

  const postureDiff = useMemo(
    () => (activeReport && previousForHost ? computeLivePostureDiff(activeReport, previousForHost) : null),
    [activeReport, previousForHost]
  );

  const hostTrend = useMemo(
    () => (activeReport ? buildHostTrendHistory(history, activeReport.snapshot.hostname, 12) : []),
    [history, activeReport]
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LIVE_CHECK_HISTORY_STORAGE_KEY,
        JSON.stringify(history.slice(0, MAX_LIVE_CHECK_HISTORY))
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [history]);

  const handleRunLiveCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setStatusNotice(null);

    if (!authorizedConfirmed) {
      setError('Confirm you have permission to run a passive header check against this target.');
      return;
    }

    const validation = validateLiveTargetUrl(targetUrl);
    if (!validation.valid) {
      setError(validation.reason || 'Enter a valid public http:// or https:// URL.');
      return;
    }

    setRunning(true);
    try {
      let report: LivePostureReport | null = null;
      const desktopBridge = (
        window as unknown as {
          PlatyPiDesktop?: {
            runLiveBountyCheck?: (payload: {
              url: string;
              authorizedConfirmed: boolean;
            }) => Promise<{
              ok: boolean;
              error?: string;
              snapshot?: {
                requestedUrl: string;
                finalUrl: string;
                hostname: string;
                statusCode: number;
                statusText: string;
                latencyMs: number;
                resolvedIps: string[];
                redirectChain: Array<{ fromUrl: string; toUrl: string; statusCode: number }>;
                headers: Record<string, string>;
                setCookies: Array<{
                  name: string;
                  secure: boolean;
                  httpOnly: boolean;
                  sameSite: string | null;
                }>;
                checkedAt: string;
              };
            }>;
          };
        }
      ).PlatyPiDesktop;

      if (desktopBridge && typeof desktopBridge.runLiveBountyCheck === 'function') {
        const ipcRes = await desktopBridge.runLiveBountyCheck({
          url: validation.normalizedUrl,
          authorizedConfirmed: true,
        });
        if (!ipcRes?.ok || !ipcRes.snapshot) {
          setError(ipcRes?.error || 'Live desktop posture check failed.');
          return;
        }
        const s = ipcRes.snapshot;
        report = analyzeLiveHttpPosture({
          requestedUrl: s.requestedUrl,
          finalUrl: s.finalUrl,
          hostname: s.hostname,
          resolvedIps: s.resolvedIps,
          statusCode: s.statusCode,
          statusText: s.statusText,
          latencyMs: s.latencyMs,
          redirectChain: s.redirectChain.map(
            (hop) => `${hop.statusCode} ${hop.fromUrl} -> ${hop.toUrl}`
          ),
          headers: s.headers,
          sanitizedSetCookies: s.setCookies.map((c) => {
            const flags: string[] = [];
            if (c.secure) flags.push('Secure');
            if (c.httpOnly) flags.push('HttpOnly');
            if (c.sameSite) flags.push(`SameSite=${c.sameSite}`);
            return `${c.name}=[REDACTED]${flags.length ? `; ${flags.join('; ')}` : ''}`;
          }),
          securityTxt: {
            checked: false,
            found: false,
            url: '',
            statusCode: null,
            contacts: [],
            expires: null,
            policyUrl: null,
            preview: '',
          },
          checkedAt: s.checkedAt,
        });
      } else {
        const response = await fetch('/api/bug-bounty/live-check', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            url: validation.normalizedUrl,
            authorizedConfirmed: true,
            checkSecurityTxt,
          }),
        });
        const data = (await response.json().catch(() => null)) as {
          ok?: boolean;
          error?: string;
          report?: LivePostureReport;
        } | null;

        if (!response.ok || !data?.ok || !data.report) {
          setError(data?.error || `Live check failed (HTTP ${response.status}).`);
          return;
        }
        report = data.report;
      }

      setActiveReport(report);
      setLoggedFindingIds({});
      setHistory((prev) => [report, ...prev.filter((item) => item.id !== report.id)].slice(0, MAX_LIVE_CHECK_HISTORY));
      setStatusNotice(
        `Checked ${report.snapshot.finalUrl} (${report.snapshot.statusCode}, ${report.snapshot.latencyMs}ms). Grade ${report.grade} with ${report.findings.length} observed gap(s).`
      );
    } catch (err) {
      setError(
        err instanceof Error
          ? `Could not reach backend live-check service: ${err.message}`
          : 'Could not reach backend live-check service.'
      );
    } finally {
      setRunning(false);
    }
  };

  const handleLogSingleFinding = (finding: LivePostureFinding) => {
    if (!activeReport) return;
    const record = buildBugBountyRecordFromLiveFinding(activeReport, finding, {
      programName: programName || activeReport.snapshot.hostname,
      platform,
      publishImmediately,
    });
    onLogRecords([record]);
    setLoggedFindingIds((prev) => ({ ...prev, [`${activeReport.id}:${finding.id}`]: true }));
    setStatusNotice(`Logged "${finding.title}" to your Bounty Vault.`);
  };

  const handleLogAllFindings = () => {
    if (!activeReport || activeReport.findings.length === 0) return;
    const records = activeReport.findings.map((finding) =>
      buildBugBountyRecordFromLiveFinding(activeReport, finding, {
        programName: programName || activeReport.snapshot.hostname,
        platform,
        publishImmediately,
      })
    );
    onLogRecords(records);
    const nextMap: Record<string, boolean> = {};
    for (const f of activeReport.findings) {
      nextMap[`${activeReport.id}:${f.id}`] = true;
    }
    setLoggedFindingIds((prev) => ({ ...prev, ...nextMap }));
    setStatusNotice(
      `Logged ${records.length} live finding(s) from ${activeReport.snapshot.hostname} into your Bounty Vault.`
    );
  };

  const handleCopyEvidence = async () => {
    if (!activeReport) return;
    try {
      await navigator.clipboard.writeText(buildLiveHeaderEvidenceText(activeReport.snapshot));
      setCopiedEvidence(true);
      window.setTimeout(() => setCopiedEvidence(false), 1800);
    } catch {
      setError('Clipboard permission unavailable. Use Download Evidence instead.');
    }
  };

  const handleDownloadMarkdown = () => {
    if (!activeReport) return;
    const slug = activeReport.snapshot.hostname.replace(/[^a-z0-9.-]/gi, '_');
    const body = exportLivePostureMarkdownReport(activeReport, postureDiff);
    downloadTextFile(body, `platypi-live-check-${slug}.md`, 'text/markdown;charset=utf-8');
  };

  const handleDownloadHtml = () => {
    if (!activeReport) return;
    const slug = activeReport.snapshot.hostname.replace(/[^a-z0-9.-]/gi, '_');
    const html = exportLivePostureHtmlReport(activeReport, postureDiff);
    downloadTextFile(html, `platypi-live-check-${slug}.html`, 'text/html;charset=utf-8');
  };

  const handleDeleteHistoryItem = (id: string) => {
    setHistory((prev) => {
      const next = prev.filter((item) => item.id !== id);
      if (activeReport?.id === id) {
        setActiveReport(next[0] ?? null);
      }
      return next;
    });
  };

  return (
    <div className="space-y-6" data-testid="bug-bounty-live-panel">
      {/* Input Form + Live Summary Grid */}
      <section className="grid grid-cols-1 xl:grid-cols-[1.05fr_0.95fr] gap-6 items-start">
        <form
          onSubmit={handleRunLiveCheck}
          className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0"
        >
          <div className="space-y-1">
            <div className="text-xs font-mono text-[#5EEAD4]">
              Live Passive Request · Single-Request Header &amp; Policy Check
            </div>
            <h3 className="text-lg font-display font-bold text-[#F8FAFC]">
              Check a Live Public Target
            </h3>
            <p className="text-xs text-[#94A3B8] leading-relaxed">
              Sends a safe, non-destructive GET request from the backend to inspect actual HTTP status, response headers, cookie security flags, passive CORS policy, and <code className="text-[#CBD5E1]">/.well-known/security.txt</code>. Only real observed results are reported—no simulated findings and no attack payloads.
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label htmlFor="live-target-url" className="block text-xs text-[#94A3B8] mb-1">
                Public Target URL
              </label>
              <input
                id="live-target-url"
                type="text"
                value={targetUrl}
                onChange={(e) => setTargetUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3 py-2.5 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs font-mono text-[#F8FAFC]"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="live-platform" className="block text-xs text-[#94A3B8] mb-1">
                  Vault Platform Label
                </label>
                <select
                  id="live-platform"
                  value={platform}
                  onChange={(e) => setPlatform(e.target.value as BugBountyRecord['platform'])}
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#2A3746] text-xs text-[#F8FAFC]"
                >
                  <option value="HackerOne">HackerOne</option>
                  <option value="Bugcrowd">Bugcrowd</option>
                  <option value="Intigriti">Intigriti</option>
                  <option value="YesWeHack">YesWeHack</option>
                  <option value="Immunefi">Immunefi</option>
                  <option value="Private VDP / Lab">Private VDP / Lab</option>
                </select>
              </div>
              <div className="flex items-end pb-1">
                <label className="flex items-center gap-2 text-xs text-[#CBD5E1] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={checkSecurityTxt}
                    onChange={(e) => setCheckSecurityTxt(e.target.checked)}
                    className="accent-[#14B8A6]"
                  />
                  <span>Also check /.well-known/security.txt</span>
                </label>
              </div>
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={authorizedConfirmed}
                onChange={(e) => setAuthorizedConfirmed(e.target.checked)}
                data-testid="live-check-auth-checkbox"
                className="mt-0.5 accent-[#14B8A6]"
              />
              <span>
                I confirm I own this site or have permission to run a passive HTTP header check on it.
              </span>
            </label>
            <label className="flex items-start gap-2.5 text-xs text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(e) => setPublishImmediately(e.target.checked)}
                className="mt-0.5 accent-[#E65C2E]"
              />
              <span>Mark logged live findings as Published immediately</span>
            </label>
          </div>

          <div className="text-[11px] text-[#8A9DB2] leading-relaxed bg-[#0B0F14] border border-[#1E293B] rounded-lg px-3 py-2.5">
            Private/local network addresses, embedded credentials, and non-HTTP schemes are automatically blocked. Cookie values are redacted before display or logging, and requests are rate-limited to 20 checks per minute.
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg bg-[#2A1215] border border-[#7F1D1D] text-xs text-[#FCA5A5]"
            >
              {error}
            </div>
          )}

          {statusNotice && !error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-[#0B1F1E] border border-[#0F766E] text-xs text-[#5EEAD4]">
              {statusNotice}
            </div>
          )}

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="submit"
              disabled={running}
              data-testid="run-live-check-btn"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-xs font-semibold bg-[#0F766E] hover:bg-[#0D9488] disabled:opacity-60 text-white transition-colors whitespace-nowrap shrink-0"
            >
              {running ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Activity className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{running ? 'Checking Live Target…' : 'Run Live Passive Check'}</span>
            </button>
            <button
              type="button"
              onClick={onOpenVault}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg text-xs font-medium bg-[#0B0F14] hover:bg-[#17202B] border border-[#2A3746] text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0"
            >
              Open Bounty Vault
            </button>
          </div>
        </form>

        {/* Latest Live Report Overview */}
        <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0">
          {!activeReport ? (
            <div className="py-12 text-center space-y-2">
              <Globe className="w-8 h-8 text-[#475569] mx-auto" aria-hidden="true" />
              <div className="text-sm font-semibold text-[#CBD5E1]">No live checks recorded yet</div>
              <p className="text-xs text-[#8A9DB2] max-w-sm mx-auto">
                Enter an authorized public URL on the left to inspect its real response headers, TLS/HSTS policy, cookie flags, and disclosure contact file.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 min-w-0">
                  <div className="text-xs font-mono text-[#5EEAD4]">Observed Live Response</div>
                  <div className="text-sm font-mono text-[#F8FAFC] break-all">
                    {activeReport.snapshot.finalUrl}
                  </div>
                  <div className="text-[11px] text-[#8A9DB2]">
                    Checked {new Date(activeReport.snapshot.checkedAt).toLocaleString()}
                  </div>
                </div>
                <div
                  className={`px-3.5 py-2 rounded-lg border text-center shrink-0 ${GRADE_COLOR[activeReport.grade]}`}
                >
                  <div className="text-xl font-display font-bold leading-none">
                    {activeReport.grade}
                  </div>
                  <div className="text-[10px] font-mono mt-1">{activeReport.score}/100</div>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-px bg-[#222D3A] border border-[#222D3A] rounded-lg overflow-hidden">
                <div className="p-3 bg-[#0B0F14]">
                  <div className="text-[10px] text-[#8A9DB2]">HTTP Status</div>
                  <div className="text-sm font-mono font-semibold text-[#F8FAFC]">
                    {activeReport.snapshot.statusCode}
                  </div>
                </div>
                <div className="p-3 bg-[#0B0F14]">
                  <div className="text-[10px] text-[#8A9DB2]">Latency</div>
                  <div className="text-sm font-mono font-semibold text-[#F8FAFC]">
                    {activeReport.snapshot.latencyMs} ms
                  </div>
                </div>
                <div className="p-3 bg-[#0B0F14]">
                  <div className="text-[10px] text-[#8A9DB2]">Observed Gaps</div>
                  <div className="text-sm font-mono font-semibold text-[#FBBF24]">
                    {activeReport.findings.length}
                  </div>
                </div>
              </div>

              <div className="text-[11px] text-[#94A3B8] space-y-1 font-mono bg-[#0B0F14] border border-[#1E293B] rounded-lg p-3">
                <div>Resolved IP(s): {activeReport.snapshot.resolvedIps.join(', ') || 'n/a'}</div>
                {activeReport.snapshot.redirectChain.length > 0 && (
                  <div className="break-all">
                    Redirects: {activeReport.snapshot.redirectChain.join(' | ')}
                  </div>
                )}
                {activeReport.snapshot.securityTxt.checked && (
                  <div>
                    security.txt:{' '}
                    {activeReport.snapshot.securityTxt.found
                      ? `Found (HTTP ${activeReport.snapshot.securityTxt.statusCode})`
                      : `Not found (HTTP ${activeReport.snapshot.securityTxt.statusCode ?? 'unreachable'})`}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeReport.findings.length > 0 && (
                  <button
                    type="button"
                    onClick={handleLogAllFindings}
                    data-testid="log-all-live-findings-btn"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold bg-[#E65C2E] hover:bg-[#D14D20] text-white transition-colors whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                    Log All ({activeReport.findings.length}) to Vault
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleCopyEvidence}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0B0F14] hover:bg-[#17202B] border border-[#2A3746] text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedEvidence ? (
                    <Check className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  {copiedEvidence ? 'Copied' : 'Copy Evidence'}
                </button>
                <button
                  type="button"
                  onClick={handleDownloadHtml}
                  data-testid="export-live-html-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0B0F14] hover:bg-[#17202B] border border-[#2A3746] text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
                >
                  <FileCode2 className="w-3.5 h-3.5" aria-hidden="true" />
                  Export HTML
                </button>
                <button
                  type="button"
                  onClick={handleDownloadMarkdown}
                  data-testid="export-live-md-btn"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium bg-[#0B0F14] hover:bg-[#17202B] border border-[#2A3746] text-[#CBD5E1] transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  Export MD
                </button>
              </div>

              {(postureDiff || hostTrend.length >= 2) && (
                <div
                  data-testid="live-posture-diff-strip"
                  className="rounded-lg border border-[#222D3A] bg-[#0B0F14] p-3 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs">
                      {postureDiff ? (
                        postureDiff.scoreDelta >= 0 ? (
                          <TrendingUp className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                        ) : (
                          <TrendingDown className="w-3.5 h-3.5 text-[#FDA4AF] shrink-0" aria-hidden="true" />
                        )
                      ) : (
                        <Activity className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />
                      )}
                      <span className="font-semibold text-[#F8FAFC]">
                        {postureDiff
                          ? `${postureDiff.scoreDelta > 0 ? '+' : ''}${postureDiff.scoreDelta} pts (${postureDiff.previousGrade} → ${postureDiff.currentGrade})`
                          : `Host Score Trend (${hostTrend.length} scans)`}
                      </span>
                      {postureDiff && (
                        <span className="text-[11px] font-mono text-[#94A3B8]">
                          +{postureDiff.newFindings.length} new · -{postureDiff.resolvedFindings.length} resolved ·{' '}
                          {postureDiff.headerChanges.length} hdr Δ
                        </span>
                      )}
                    </div>

                    {postureDiff && (
                      <button
                        type="button"
                        onClick={() => setShowDiffDetails((v) => !v)}
                        className="text-[11px] font-semibold text-[#5EEAD4] hover:text-white whitespace-nowrap shrink-0"
                      >
                        {showDiffDetails ? 'Hide Diff' : 'Inspect Diff'}
                      </button>
                    )}
                  </div>

                  {hostTrend.length >= 2 && (
                    <div className="flex items-center gap-3">
                      <svg
                        viewBox="0 0 180 34"
                        className="w-44 h-8 shrink-0"
                        role="img"
                        aria-label={`Posture score trend for ${activeReport.snapshot.hostname}`}
                      >
                        <line x1="0" y1="30" x2="180" y2="30" stroke="#1E293B" strokeWidth="1" />
                        <polyline
                          fill="none"
                          stroke="#14B8A6"
                          strokeWidth="2"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          points={hostTrend
                            .map((pt, idx) => {
                              const x = (idx / Math.max(1, hostTrend.length - 1)) * 172 + 4;
                              const y = 30 - (Math.max(0, Math.min(100, pt.score)) / 100) * 24;
                              return `${x.toFixed(1)},${y.toFixed(1)}`;
                            })
                            .join(' ')}
                        />
                        {hostTrend.map((pt, idx) => {
                          const x = (idx / Math.max(1, hostTrend.length - 1)) * 172 + 4;
                          const y = 30 - (Math.max(0, Math.min(100, pt.score)) / 100) * 24;
                          const isLast = idx === hostTrend.length - 1;
                          return (
                            <circle
                              key={pt.reportId}
                              cx={x.toFixed(1)}
                              cy={y.toFixed(1)}
                              r={isLast ? 3.2 : 2}
                              fill={isLast ? '#E65C2E' : '#5EEAD4'}
                            />
                          );
                        })}
                      </svg>
                      <div className="text-[11px] font-mono text-[#94A3B8] truncate">
                        {hostTrend[0].score} → {hostTrend[hostTrend.length - 1].score}/100 across {hostTrend.length} checks
                      </div>
                    </div>
                  )}

                  {postureDiff && showDiffDetails && (
                    <div className="pt-2 border-t border-[#1E293B] space-y-2 text-[11px] font-mono">
                      {postureDiff.newFindings.length > 0 && (
                        <div className="text-[#FDA4AF]">
                          New: {postureDiff.newFindings.map((f) => f.title).join(' · ')}
                        </div>
                      )}
                      {postureDiff.resolvedFindings.length > 0 && (
                        <div className="text-[#5EEAD4]">
                          Resolved: {postureDiff.resolvedFindings.map((f) => f.title).join(' · ')}
                        </div>
                      )}
                      {postureDiff.headerChanges.length > 0 && (
                        <div className="space-y-1 max-h-28 overflow-y-auto text-[#CBD5E1]">
                          {postureDiff.headerChanges.map((hc) => (
                            <div key={hc.name} className="break-words">
                              <span
                                className={
                                  hc.kind === 'added'
                                    ? 'text-[#5EEAD4]'
                                    : hc.kind === 'removed'
                                      ? 'text-[#FDA4AF]'
                                      : 'text-[#FDE047]'
                                }
                              >
                                [{hc.kind}]
                              </span>{' '}
                              {hc.name}:{' '}
                              {hc.kind === 'added'
                                ? hc.currentValue
                                : hc.kind === 'removed'
                                  ? hc.previousValue
                                  : `${hc.previousValue} → ${hc.currentValue}`}
                            </div>
                          ))}
                        </div>
                      )}
                      {postureDiff.newFindings.length === 0 &&
                        postureDiff.resolvedFindings.length === 0 &&
                        postureDiff.headerChanges.length === 0 && (
                          <div className="text-[#94A3B8]">
                            No finding or header changes since {new Date(postureDiff.previousCheckedAt).toLocaleString()}.
                          </div>
                        )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </section>

      {/* Active Report Findings, Passed Checks & Raw Headers */}
      {activeReport && (
        <section className="grid grid-cols-1 xl:grid-cols-[1.2fr_0.8fr] gap-6 items-start">
          {/* Findings */}
          <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 sm:p-6 space-y-4 min-w-0">
            <div className="flex items-center justify-between gap-3">
              <h4 className="text-sm font-display font-bold text-[#F8FAFC] flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#FBBF24]" aria-hidden="true" />
                Observed Gaps ({activeReport.findings.length})
              </h4>
            </div>

            {activeReport.findings.length === 0 ? (
              <div className="p-4 rounded-lg bg-[#0B1F1E] border border-[#0F766E] text-xs text-[#5EEAD4] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                All checked transport, header, cookie, and disclosure checks passed on this live response.
              </div>
            ) : (
              <div className="space-y-3">
                {activeReport.findings.map((finding) => {
                  const key = `${activeReport.id}:${finding.id}`;
                  const logged = Boolean(loggedFindingIds[key]);
                  return (
                    <div
                      key={finding.id}
                      className="p-4 rounded-lg bg-[#0B0F14] border border-[#222D3A] space-y-2"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-0.5 min-w-0">
                          <div className="text-xs font-semibold text-[#F8FAFC]">
                            {finding.title}
                          </div>
                          <div className="text-[11px] font-mono flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className={SEVERITY_TEXT[finding.severity] || 'text-[#CBD5E1]'}>
                              {finding.severity} (CVSS {finding.cvssScore.toFixed(1)})
                            </span>
                            <span className="text-[#64748B]">·</span>
                            <span className="text-[#94A3B8]">{finding.category}</span>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleLogSingleFinding(finding)}
                          disabled={logged}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[11px] font-semibold bg-[#17202B] hover:bg-[#1E2A38] disabled:opacity-60 border border-[#2C3A4C] text-[#5EEAD4] transition-colors whitespace-nowrap shrink-0"
                        >
                          {logged ? (
                            <Check className="w-3 h-3" aria-hidden="true" />
                          ) : (
                            <Plus className="w-3 h-3" aria-hidden="true" />
                          )}
                          {logged ? 'Logged' : 'Log to Vault'}
                        </button>
                      </div>
                      <div className="text-[11px] font-mono text-[#CBD5E1] break-words bg-[#11161D] border border-[#1E293B] rounded px-2.5 py-1.5">
                        {finding.observedEvidence}
                      </div>
                      <div className="text-[11px] text-[#94A3B8] leading-relaxed">
                        <span className="text-[#CBD5E1] font-medium">Fix: </span>
                        {finding.remediationAdvice}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Passed Checks & Sanitized Headers */}
          <div className="space-y-6 min-w-0">
            <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-display font-bold text-[#F8FAFC] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#5EEAD4]" aria-hidden="true" />
                Passed Checks ({activeReport.passedChecks.length})
              </h4>
              {activeReport.passedChecks.length === 0 ? (
                <div className="text-xs text-[#8A9DB2]">No checks passed on this response.</div>
              ) : (
                <ul className="space-y-2">
                  {activeReport.passedChecks.map((item) => (
                    <li
                      key={item.id}
                      className="text-xs bg-[#0B0F14] border border-[#1E293B] rounded-lg p-2.5"
                    >
                      <div className="font-semibold text-[#5EEAD4]">{item.label}</div>
                      <div className="text-[11px] font-mono text-[#94A3B8] break-all mt-0.5">
                        {item.detail}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-display font-bold text-[#F8FAFC]">
                Actual Response Headers ({Object.keys(activeReport.snapshot.headers).length})
              </h4>
              <pre className="text-[11px] font-mono text-[#CBD5E1] bg-[#0B0F14] border border-[#1E293B] rounded-lg p-3 overflow-x-auto max-h-72 overflow-y-auto whitespace-pre-wrap break-all">
                {Object.entries(activeReport.snapshot.headers)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([k, v]) => `${k}: ${v}`)
                  .join('\n') || '(No response headers returned)'}
                {activeReport.snapshot.sanitizedSetCookies.length > 0
                  ? `\n${activeReport.snapshot.sanitizedSetCookies
                      .map((c) => `set-cookie: ${c}`)
                      .join('\n')}`
                  : ''}
              </pre>
            </div>
          </div>
        </section>
      )}

      {/* Persisted Check History */}
      {history.length > 0 && (
        <section className="bg-[#11161D] border border-[#222D3A] rounded-xl p-5 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h4 className="text-sm font-display font-bold text-[#F8FAFC]">
              Recent Live Checks ({history.length})
            </h4>
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                setActiveReport(null);
              }}
              className="text-xs text-[#94A3B8] hover:text-[#FDA4AF] transition-colors whitespace-nowrap shrink-0"
            >
              Clear History
            </button>
          </div>
          <div className="divide-y divide-[#1E293B]">
            {history.map((item) => {
              const isSelected = activeReport?.id === item.id;
              return (
                <div
                  key={item.id}
                  className={`py-2.5 flex flex-wrap items-center justify-between gap-3 ${
                    isSelected ? 'text-[#F8FAFC]' : 'text-[#94A3B8]'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => setActiveReport(item)}
                    className="text-left min-w-0 flex-1 hover:text-[#F8FAFC] transition-colors"
                  >
                    <div className="text-xs font-mono truncate">{item.snapshot.finalUrl}</div>
                    <div className="text-[11px] text-[#64748B]">
                      Grade {item.grade} ({item.score}/100) · HTTP {item.snapshot.statusCode} ·{' '}
                      {item.findings.length} gap(s) ·{' '}
                      {new Date(item.snapshot.checkedAt).toLocaleString()}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDeleteHistoryItem(item.id)}
                    aria-label={`Remove check for ${item.snapshot.hostname}`}
                    className="p-1.5 rounded hover:bg-[#1E293B] text-[#64748B] hover:text-[#FDA4AF] transition-colors shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
