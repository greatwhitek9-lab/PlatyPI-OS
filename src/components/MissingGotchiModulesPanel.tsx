/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useMemo, useState } from 'react';
import { Binary, Globe, Network, Shield, Upload } from 'lucide-react';
import {
  analyzeIpv4Cidr,
  auditEmailDnsTxtRecords,
  auditOwaspHttpHeaders,
  computeCvssQuickScore,
  identifyFirmwareMagicBytes,
  type FirmwareSignatureResult,
} from '../utils/gotchiModulesEngine';

type SquadModuleId = 'wombat' | 'echidna' | 'dingo' | 'tassie' | 'casso';

export const MissingGotchiModulesPanel: React.FC = () => {
  const [activeMod, setActiveMod] = useState<SquadModuleId>('wombat');

  // Wombatgotchi: firmware hex / file header triage
  const [hexInput, setHexInput] = useState('7F 45 4C 46 02 01 01 00');
  const [uploadedSig, setUploadedSig] = useState<FirmwareSignatureResult | null>(null);

  // Echidnagotchi: OWASP headers
  const [headersInput, setHeadersInput] = useState(
    'Content-Security-Policy: default-src \'self\'\nX-Content-Type-Options: nosniff\nReferrer-Policy: strict-origin-when-cross-origin'
  );

  // Dingogotchi: SPF / DMARC
  const [dnsTxtInput, setDnsTxtInput] = useState(
    'v=spf1 include:_spf.example.com ~all\nv=DMARC1; p=none; rua=mailto:dmarc@example.com'
  );

  // Tassiegotchi: CVSS v3.1 quick triage
  const [av, setAv] = useState<'N' | 'A' | 'L' | 'P'>('N');
  const [ac, setAc] = useState<'L' | 'H'>('L');
  const [pr, setPr] = useState<'N' | 'L' | 'H'>('N');
  const [ui, setUi] = useState<'N' | 'R'>('R');
  const [imp, setImp] = useState<'L' | 'M' | 'H'>('H');

  // CassoGotchi: CIDR calculator
  const [cidrInput, setCidrInput] = useState('192.168.10.0/24');

  const hexSig = useMemo(() => {
    const clean = hexInput.replace(/[^0-9a-fA-F]/g, '');
    const bytes = new Uint8Array(
      (clean.match(/.{1,2}/g) ?? []).slice(0, 16).map((h) => parseInt(h, 16))
    );
    return identifyFirmwareMagicBytes(bytes);
  }, [hexInput]);

  const headerAudit = useMemo(() => auditOwaspHttpHeaders(headersInput), [headersInput]);
  const dnsAudit = useMemo(() => auditEmailDnsTxtRecords(dnsTxtInput), [dnsTxtInput]);
  const cvss = useMemo(
    () =>
      computeCvssQuickScore({
        attackVector: av,
        attackComplexity: ac,
        privilegesRequired: pr,
        userInteraction: ui,
        impactLevel: imp,
      }),
    [av, ac, pr, ui, imp]
  );
  const cidrResult = useMemo(() => analyzeIpv4Cidr(cidrInput), [cidrInput]);

  const handleFirmwareFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const slice = file.slice(0, 32);
    const reader = new FileReader();
    reader.onload = () => {
      const buf = new Uint8Array(reader.result as ArrayBuffer);
      setUploadedSig(identifyFirmwareMagicBytes(buf));
    };
    reader.readAsArrayBuffer(slice);
    e.target.value = '';
  };

  const tabs: Array<{ id: SquadModuleId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'wombat', label: 'Wombatgotchi · Firmware', icon: Binary },
    { id: 'echidna', label: 'Echidnagotchi · Headers', icon: Shield },
    { id: 'dingo', label: 'Dingogotchi · DNS Auth', icon: Globe },
    { id: 'tassie', label: 'Tassiegotchi · CVSS', icon: Shield },
    { id: 'casso', label: 'CassoGotchi · CIDR', icon: Network },
  ];

  return (
    <div className="space-y-4" data-testid="missing-gotchi-modules-panel">
      <div className="flex flex-wrap gap-1.5 bg-[#11161D] border border-[#24303D] p-1 rounded-xl">
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveMod(t.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                activeMod === t.id
                  ? 'bg-[#E65C2E] text-white'
                  : 'text-[#9FB0C3] hover:text-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" aria-hidden="true" />
              {t.label}
            </button>
          );
        })}
      </div>

      <div className="rounded-xl border border-[#24303D] bg-[#11161D] p-5 text-xs space-y-4">
        {activeMod === 'wombat' && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-base font-display font-semibold text-[#F8FAFC]">
                Firmware Magic-Byte &amp; Header Triage
              </h3>
              <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                Inspect Local Binary Header
                <input type="file" onChange={handleFirmwareFile} className="sr-only" />
              </label>
            </div>
            <input
              type="text"
              value={hexInput}
              onChange={(e) => setHexInput(e.target.value)}
              placeholder="Paste hex bytes (e.g. 7F 45 4C 46 or 68 73 71 73)"
              className="w-full px-3 py-2 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[#F8FAFC]"
            />
            <div className="rounded-lg border border-[#222D3A] bg-[#0B0F14] p-3.5 space-y-1">
              <p className="font-mono text-[#14B8A6]">{(uploadedSig ?? hexSig).magicHex}</p>
              <p className="font-semibold text-[#F8FAFC]">{(uploadedSig ?? hexSig).format}</p>
              <p className="text-[#9FB0C3]">{(uploadedSig ?? hexSig).notes}</p>
            </div>
          </div>
        )}

        {activeMod === 'echidna' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-semibold text-[#F8FAFC]">
                OWASP Security Header &amp; CSP Auditor
              </h3>
              <span className="font-mono text-sm font-bold text-[#14B8A6]">
                Score: {headerAudit.score}%
              </span>
            </div>
            <textarea
              rows={5}
              value={headersInput}
              onChange={(e) => setHeadersInput(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[11px] text-[#F8FAFC]"
            />
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {headerAudit.checks.map((c) => (
                <div
                  key={c.header}
                  className={`p-2.5 rounded border ${
                    c.present
                      ? 'border-emerald-500/40 bg-emerald-500/10'
                      : 'border-amber-500/40 bg-amber-500/10'
                  }`}
                >
                  <p className="font-mono font-semibold text-[#F8FAFC]">
                    {c.present ? 'PASS' : 'MISSING'} · {c.header}
                  </p>
                  <p className="text-[11px] text-[#CBD5E1] mt-0.5">
                    {c.present ? c.value : c.recommendation}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {activeMod === 'dingo' && (
          <div className="space-y-3">
            <h3 className="text-base font-display font-semibold text-[#F8FAFC]">
              Passive DNS Email Auth Checker (SPF / DMARC)
            </h3>
            <textarea
              rows={4}
              value={dnsTxtInput}
              onChange={(e) => setDnsTxtInput(e.target.value)}
              className="w-full px-3 py-2 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[11px] text-[#F8FAFC]"
            />
            <div className="grid grid-cols-2 gap-3 font-mono">
              <div className="p-3 rounded bg-[#0B0F14] border border-[#222D3A]">
                <span className="text-[#8A9DB2] block">SPF Posture</span>
                <span className="text-[#14B8A6] font-semibold">{dnsAudit.spfStatus}</span>
              </div>
              <div className="p-3 rounded bg-[#0B0F14] border border-[#222D3A]">
                <span className="text-[#8A9DB2] block">DMARC Policy</span>
                <span className="text-[#F59E0B] font-semibold">{dnsAudit.dmarcPolicy}</span>
              </div>
            </div>
            {dnsAudit.recommendations.length > 0 && (
              <ul className="list-disc pl-5 text-[#CBD5E1] space-y-1">
                {dnsAudit.recommendations.map((r) => (
                  <li key={r}>{r}</li>
                ))}
              </ul>
            )}
          </div>
        )}

        {activeMod === 'tassie' && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-display font-semibold text-[#F8FAFC]">
                CVSS v3.1 Quick Triage Calculator
              </h3>
              <span className="font-mono text-base font-bold text-[#F59E0B]">
                {cvss.score} ({cvss.severity.toUpperCase()})
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
              <label className="space-y-1">
                <span className="text-[#8A9DB2] block">Attack Vector</span>
                <select value={av} onChange={(e) => setAv(e.target.value as 'N' | 'A' | 'L' | 'P')} className="w-full px-2 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]">
                  <option value="N">Network</option>
                  <option value="A">Adjacent</option>
                  <option value="L">Local</option>
                  <option value="P">Physical</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8A9DB2] block">Complexity</span>
                <select value={ac} onChange={(e) => setAc(e.target.value as 'L' | 'H')} className="w-full px-2 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]">
                  <option value="L">Low</option>
                  <option value="H">High</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8A9DB2] block">Privileges</span>
                <select value={pr} onChange={(e) => setPr(e.target.value as 'N' | 'L' | 'H')} className="w-full px-2 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]">
                  <option value="N">None</option>
                  <option value="L">Low</option>
                  <option value="H">High</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8A9DB2] block">Interaction</span>
                <select value={ui} onChange={(e) => setUi(e.target.value as 'N' | 'R')} className="w-full px-2 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]">
                  <option value="N">None</option>
                  <option value="R">Required</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[#8A9DB2] block">Impact</span>
                <select value={imp} onChange={(e) => setImp(e.target.value as 'L' | 'M' | 'H')} className="w-full px-2 py-1.5 rounded bg-[#0B0F14] border border-[#2C3A4B] text-[#F8FAFC]">
                  <option value="L">Low</option>
                  <option value="M">Medium</option>
                  <option value="H">High</option>
                </select>
              </label>
            </div>
          </div>
        )}

        {activeMod === 'casso' && (
          <div className="space-y-3">
            <h3 className="text-base font-display font-semibold text-[#F8FAFC]">
              IPv4 CIDR &amp; VLAN Segmentation Helper
            </h3>
            <input
              type="text"
              value={cidrInput}
              onChange={(e) => setCidrInput(e.target.value)}
              placeholder="e.g. 10.20.30.0/24"
              className="w-full max-w-xs px-3 py-2 rounded bg-[#0B0F14] border border-[#2C3A4B] font-mono text-[#F8FAFC]"
            />
            {cidrResult.ok ? (
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono">
                <div className="p-3 rounded bg-[#0B0F14] border border-[#222D3A]">
                  <dt className="text-[#8A9DB2]">Network</dt>
                  <dd className="text-[#F8FAFC] mt-0.5">{cidrResult.networkAddress}</dd>
                </div>
                <div className="p-3 rounded bg-[#0B0F14] border border-[#222D3A]">
                  <dt className="text-[#8A9DB2]">Broadcast</dt>
                  <dd className="text-[#F8FAFC] mt-0.5">{cidrResult.broadcastAddress}</dd>
                </div>
                <div className="p-3 rounded bg-[#0B0F14] border border-[#222D3A]">
                  <dt className="text-[#8A9DB2]">Netmask / Hosts</dt>
                  <dd className="text-[#14B8A6] mt-0.5">
                    {cidrResult.netmask} ({cidrResult.usableHosts})
                  </dd>
                </div>
                <div className="p-3 rounded bg-[#0B0F14] border border-[#222D3A]">
                  <dt className="text-[#8A9DB2]">Address Scope</dt>
                  <dd className="text-[#F59E0B] mt-0.5">
                    {cidrResult.isRfc1918Private ? 'RFC 1918 Private' : 'Public / Special'}
                  </dd>
                </div>
              </dl>
            ) : (
              <p className="text-amber-300 font-mono">{cidrResult.error}</p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
