/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  analyzeDeauthFloodIndicators,
  analyzeEvilTwinSpoofing,
  analyzeMitmArpAnomalies,
  parseArpTableText,
  type ApObservation,
  type ThreatFinding,
} from '../utils/gotchiModulesEngine';

const SEVERITY_STYLES: Record<ThreatFinding['severity'], string> = {
  low: 'border-sky-500/40 bg-sky-500/10 text-sky-200',
  medium: 'border-amber-500/40 bg-amber-500/10 text-amber-200',
  high: 'border-orange-500/50 bg-orange-500/10 text-orange-200',
  critical: 'border-rose-500/60 bg-rose-500/15 text-rose-100',
};

interface GatorgotchiDefensePanelProps {
  onFindingsDetected?: (findings: ThreatFinding[]) => void;
}

export const GatorgotchiDefensePanel: React.FC<GatorgotchiDefensePanelProps> = ({
  onFindingsDetected,
}) => {
  const reportedIdsRef = useRef<Set<string>>(new Set());
  const [deauthRate, setDeauthRate] = useState<string>('0');
  const [disassocRate, setDisassocRate] = useState<string>('0');
  const [uniqueTargets, setUniqueTargets] = useState<string>('0');
  const [reasonCodesInput, setReasonCodesInput] = useState<string>('');

  const [gatewayIp, setGatewayIp] = useState<string>('');
  const [arpText, setArpText] = useState<string>('');

  const [apListText, setApListText] = useState<string>('');

  const findings = useMemo(() => {
    const out: ThreatFinding[] = [];

    const reasonCodes = reasonCodesInput
      .split(/[,\s]+/)
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 0);

    out.push(
      ...analyzeDeauthFloodIndicators({
        deauthFramesPerMin: Number(deauthRate) || 0,
        disassocFramesPerMin: Number(disassocRate) || 0,
        uniqueTargetCount: Number(uniqueTargets) || 0,
        reasonCodes,
      })
    );

    if (arpText.trim()) {
      out.push(...analyzeMitmArpAnomalies(parseArpTableText(arpText), gatewayIp));
    }

    if (apListText.trim()) {
      const observations: ApObservation[] = [];
      for (const line of apListText.split(/\r?\n/)) {
        const parts = line.split(',').map((p) => p.trim());
        if (parts.length < 3) continue;
        const [ssid, bssid, security, chStr] = parts;
        observations.push({
          ssid,
          bssid,
          security,
          channel: Number(chStr) || 0,
        });
      }
      out.push(...analyzeEvilTwinSpoofing(observations));
    }

    return out;
  }, [deauthRate, disassocRate, uniqueTargets, reasonCodesInput, arpText, gatewayIp, apListText]);

  useEffect(() => {
    if (!onFindingsDetected || findings.length === 0) return;
    const fresh = findings.filter((f) => !reportedIdsRef.current.has(f.id));
    if (fresh.length === 0) return;
    fresh.forEach((f) => reportedIdsRef.current.add(f.id));
    onFindingsDetected(fresh);
  }, [findings, onFindingsDetected]);

  return (
    <div className="space-y-5" data-testid="gatorgotchi-defense-panel">
      <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-xs font-mono text-[#14B8A6]">Gatorgotchi Defensive Threat Monitor</p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC] mt-0.5">
              Deauth Flood, ARP/Gateway MITM &amp; Evil-Twin Spoofing Detector
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 text-xs font-mono text-[#4ADE80]">
            <ShieldCheck className="w-4 h-4" aria-hidden="true" />
            Receive-Only Defensive Policy
          </span>
        </div>
        <p className="text-xs text-[#9FB0C3]">
          Paste real telemetry from your monitoring tools or OS tables to detect deauthentication floods, ARP/MITM conflicts, and rogue AP security downgrades. Offensive execution (sending deauth, MITM, or spoofing attacks) is strictly disabled.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 text-xs">
        {/* Deauth Flood Telemetry */}
        <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-4 space-y-3">
          <h3 className="font-semibold text-[#F8FAFC]">1. Deauth / Disassoc Rates</h3>
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[#8A9DB2] block">Deauth / min</span>
              <input
                type="number"
                min={0}
                value={deauthRate}
                onChange={(e) => setDeauthRate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[#F8FAFC]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8A9DB2] block">Disassoc / min</span>
              <input
                type="number"
                min={0}
                value={disassocRate}
                onChange={(e) => setDisassocRate(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[#F8FAFC]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8A9DB2] block">Affected Clients</span>
              <input
                type="number"
                min={0}
                value={uniqueTargets}
                onChange={(e) => setUniqueTargets(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[#F8FAFC]"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[#8A9DB2] block">Reason Codes</span>
              <input
                type="text"
                placeholder="e.g. 1, 7"
                value={reasonCodesInput}
                onChange={(e) => setReasonCodesInput(e.target.value)}
                className="w-full px-2.5 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[#F8FAFC]"
              />
            </label>
          </div>
        </div>

        {/* ARP / MITM Table */}
        <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-4 space-y-2.5">
          <h3 className="font-semibold text-[#F8FAFC]">2. ARP / MITM Anomaly Check</h3>
          <input
            type="text"
            placeholder="Gateway IP (optional, e.g. 192.168.1.1)"
            value={gatewayIp}
            onChange={(e) => setGatewayIp(e.target.value)}
            className="w-full px-2.5 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[#F8FAFC]"
          />
          <textarea
            rows={4}
            placeholder="Paste `arp -a` or `ip neigh` lines..."
            value={arpText}
            onChange={(e) => setArpText(e.target.value)}
            className="w-full px-2.5 py-2 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[11px] text-[#F8FAFC] placeholder:text-[#5B6E82]"
          />
        </div>

        {/* Evil Twin / Spoofing Check */}
        <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-4 space-y-2.5">
          <h3 className="font-semibold text-[#F8FAFC]">3. Evil-Twin / SSID Spoof Check</h3>
          <p className="text-[11px] text-[#8A9DB2]">One AP per line: SSID, BSSID, Security, Channel</p>
          <textarea
            rows={5}
            placeholder={'CorpWiFi, AA:BB:CC:11:22:33, WPA3-SAE, 36\nCorpWiFi, DE:AD:BE:EF:00:01, Open, 6'}
            value={apListText}
            onChange={(e) => setApListText(e.target.value)}
            className="w-full px-2.5 py-2 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[11px] text-[#F8FAFC] placeholder:text-[#5B6E82]"
          />
        </div>
      </div>

      {/* Findings */}
      <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 space-y-3">
        <div className="flex items-center justify-between text-xs">
          <h3 className="font-display font-semibold text-sm text-[#F8FAFC] inline-flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 text-[#E65C2E]" aria-hidden="true" />
            Defensive Detection Results ({findings.length})
          </h3>
        </div>
        {findings.length === 0 ? (
          <div className="flex items-center gap-2 text-xs text-[#4ADE80] p-3 rounded-lg bg-[#0B0F14] border border-[#222D3A]">
            <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
            No anomalies triggered from the currently entered telemetry.
          </div>
        ) : (
          <div className="space-y-2.5">
            {findings.map((f) => (
              <div
                key={f.id}
                className={`rounded-lg border p-3.5 text-xs space-y-1.5 ${SEVERITY_STYLES[f.severity]}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    {f.title}
                  </span>
                  <span className="font-mono uppercase text-[10px]">{f.severity}</span>
                </div>
                <p className="font-mono text-[11px] opacity-90">{f.evidence}</p>
                <p className="text-[11px] opacity-95">
                  <strong>Mitigation:</strong> {f.mitigation}
                </p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
