import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BookOpen,
  Brain,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Coins,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Globe,
  Link2,
  Loader2,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
} from 'lucide-react';
import type { CompanionId } from '../data/seedData';
import type { PublicAiWalletSnapshot } from '../utils/aiCoinWalletLogic';
import { downloadTextFile } from '../utils/browserDownload';
import { safeReadJsonResponse } from '../utils/geminiErrorLogic';
import {
  buildExportableMarkdownReport,
  DEEP_RESEARCH_PRESETS,
  DEEP_RESEARCH_STORAGE_KEY,
  FOCUS_CATEGORY_META,
  type InlineToken,
  isSafeHttpUrl,
  parseMarkdownBlocks,
  parseSavedDossiers,
  type ProofOfWorkStep,
  type ResearchCitation,
  type ResearchDepth,
  type ResearchFocusCategory,
  type ResearchFollowUpMessage,
  type ResearchToolScope,
  type ResearchVisualArtifact,
  type SavedResearchDossier,
  serializeSavedDossiers,
  validateResearchQuery,
} from '../utils/deepResearchLogic';

interface DeepResearchAgentPanelProps {
  activeCompanion?: CompanionId;
  aiWallet?: PublicAiWalletSnapshot | null;
  onWalletUpdated?: (wallet: PublicAiWalletSnapshot) => void;
  onOpenTokenStore?: (
    tab?: import('./UrbanPoacherTokenModal').UrbanPoacherModalTab,
    pauseNotice?: import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate | null
  ) => void;
  onEarnTrainingXp?: (rewardKey: string, amount: number, reason: string) => void;
  onDispatchToStudio?: (promptText: string) => void;
  incomingQuery?: string;
  onClearIncomingQuery?: () => void;
}

type MissionPhase = 'idle' | 'planning' | 'plan-ready' | 'researching' | 'completed' | 'failed';

const FOCUS_ORDER: ResearchFocusCategory[] = [
  'vulnerability',
  'osint',
  'architecture',
  'wireless-protocol',
];

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${String(s).padStart(2, '0')}s` : `${s}s`;
}

const SafeInlineTokens: React.FC<{ tokens: InlineToken[] }> = ({ tokens }) => (
  <>
    {tokens.map((tok, idx) => {
      if (tok.type === 'bold') {
        return (
          <strong key={idx} className="font-semibold text-[#F8FAFC]">
            {tok.value}
          </strong>
        );
      }
      if (tok.type === 'code') {
        return (
          <code
            key={idx}
            className="px-1.5 py-0.5 rounded bg-[#05080C] border border-[#1E293B] font-mono text-[11px] text-[#5EEAD4]"
          >
            {tok.value}
          </code>
        );
      }
      if (tok.type === 'link') {
        if (isSafeHttpUrl(tok.url)) {
          return (
            <a
              key={idx}
              href={tok.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-[#5EEAD4] hover:text-[#99F6E4] underline decoration-[#14B8A6]/50 underline-offset-2 break-words"
            >
              {tok.label}
              <ExternalLink className="w-3 h-3 inline shrink-0" aria-hidden="true" />
            </a>
          );
        }
        return <React.Fragment key={idx}>{tok.label}</React.Fragment>;
      }
      return <React.Fragment key={idx}>{tok.value}</React.Fragment>;
    })}
  </>
);

const SafeMarkdownReport: React.FC<{ markdown: string }> = ({ markdown }) => {
  const blocks = useMemo(() => parseMarkdownBlocks(markdown), [markdown]);

  return (
    <div className="space-y-3.5 text-sm text-[#CBD5E1] leading-relaxed">
      {blocks.map((block, idx) => {
        if (block.type === 'heading') {
          if (block.level === 1) {
            return (
              <h2
                key={idx}
                className="text-lg font-display font-bold text-[#F8FAFC] pt-2 border-b border-[#222D3A] pb-1.5"
              >
                {block.text}
              </h2>
            );
          }
          if (block.level === 2) {
            return (
              <h3
                key={idx}
                className="text-base font-display font-semibold text-[#F8FAFC] pt-2.5 flex items-center gap-2"
              >
                <span className="w-1.5 h-4 rounded-sm bg-[#E65C2E] shrink-0" aria-hidden="true" />
                {block.text}
              </h3>
            );
          }
          return (
            <h4 key={idx} className="text-sm font-semibold text-[#5EEAD4] pt-1.5">
              {block.text}
            </h4>
          );
        }

        if (block.type === 'paragraph') {
          return (
            <p key={idx} className="text-xs sm:text-sm text-[#CBD5E1] leading-relaxed">
              <SafeInlineTokens tokens={block.tokens} />
            </p>
          );
        }

        if (block.type === 'blockquote') {
          return (
            <blockquote
              key={idx}
              className="border-l-2 border-[#14B8A6] bg-[#0B0F14] px-3.5 py-2.5 rounded-r-lg text-xs text-[#CBD5E1]"
            >
              <SafeInlineTokens tokens={block.tokens} />
            </blockquote>
          );
        }

        if (block.type === 'list') {
          const ListTag = block.ordered ? 'ol' : 'ul';
          return (
            <ListTag
              key={idx}
              className={`${
                block.ordered ? 'list-decimal' : 'list-disc'
              } pl-5 space-y-1.5 text-xs sm:text-sm text-[#CBD5E1]`}
            >
              {block.items.map((itemTokens, itemIdx) => (
                <li key={itemIdx} className="leading-relaxed">
                  <SafeInlineTokens tokens={itemTokens} />
                </li>
              ))}
            </ListTag>
          );
        }

        if (block.type === 'code') {
          return (
            <div
              key={idx}
              className="rounded-lg bg-[#05080C] border border-[#1E293B] overflow-hidden"
            >
              {block.language && (
                <div className="px-3 py-1 bg-[#0D131B] border-b border-[#1E293B] text-[10px] font-mono uppercase tracking-wider text-[#8A9DB2]">
                  {block.language}
                </div>
              )}
              <pre className="p-3.5 text-[11px] font-mono text-[#E2E8F0] overflow-x-auto leading-relaxed">
                {block.code}
              </pre>
            </div>
          );
        }

        if (block.type === 'table') {
          return (
            <div
              key={idx}
              className="overflow-x-auto rounded-lg border border-[#24303D] bg-[#0B0F14]"
            >
              <table className="w-full text-left text-xs border-collapse">
                <thead>
                  <tr className="bg-[#121A24] border-b border-[#24303D]">
                    {block.headers.map((header, hIdx) => (
                      <th
                        key={hIdx}
                        className="px-3 py-2 font-semibold text-[#F8FAFC] whitespace-nowrap"
                      >
                        {header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#1D2733]">
                  {block.rows.map((row, rIdx) => (
                    <tr key={rIdx} className="hover:bg-[#141D28]/60">
                      {row.map((cell, cIdx) => (
                        <td key={cIdx} className="px-3 py-2 text-[#CBD5E1] align-top">
                          <SafeInlineTokens
                            tokens={parseMarkdownBlocks(cell)[0]?.type === 'paragraph'
                              ? (parseMarkdownBlocks(cell)[0] as { type: 'paragraph'; tokens: InlineToken[] }).tokens
                              : [{ type: 'text', value: cell }]}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }

        return null;
      })}
    </div>
  );
};

export const DeepResearchAgentPanel: React.FC<DeepResearchAgentPanelProps> = ({
  activeCompanion = 'platygotchi',
  aiWallet = null,
  onWalletUpdated,
  onOpenTokenStore,
  onEarnTrainingXp,
  onDispatchToStudio,
  incomingQuery = '',
  onClearIncomingQuery,
}) => {
  const [query, setQuery] = useState('');
  const [focusCategory, setFocusCategory] = useState<ResearchFocusCategory>('vulnerability');
  const [depth, setDepth] = useState<ResearchDepth>('standard');
  const [toolScope, setToolScope] = useState<ResearchToolScope>('all');
  const [collaborativePlanning, setCollaborativePlanning] = useState(false);
  const [includeVisualizations, setIncludeVisualizations] = useState(false);

  const [phase, setPhase] = useState<MissionPhase>('idle');
  const [activeInteractionId, setActiveInteractionId] = useState<string | null>(null);
  const [activeQueryLabel, setActiveQueryLabel] = useState('');
  const [planMarkdown, setPlanMarkdown] = useState('');
  const [planFeedback, setPlanFeedback] = useState('');
  const [reportMarkdown, setReportMarkdown] = useState('');
  const [proofOfWork, setProofOfWork] = useState<ProofOfWorkStep[]>([]);
  const [citations, setCitations] = useState<ResearchCitation[]>([]);
  const [visuals, setVisuals] = useState<ResearchVisualArtifact[]>([]);
  const [followUps, setFollowUps] = useState<ResearchFollowUpMessage[]>([]);
  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpBusy, setFollowUpBusy] = useState(false);
  const [followUpError, setFollowUpError] = useState('');

  const [errorMessage, setErrorMessage] = useState('');
  const [statusNotice, setStatusNotice] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [copiedReport, setCopiedReport] = useState(false);

  const [savedDossiers, setSavedDossiers] = useState<SavedResearchDossier[]>(() => {
    try {
      return parseSavedDossiers(window.localStorage.getItem(DEEP_RESEARCH_STORAGE_KEY));
    } catch {
      return [];
    }
  });
  const [selectedDossierId, setSelectedDossierId] = useState<string | null>(null);

  const pollTimerRef = useRef<number | null>(null);
  const elapsedTimerRef = useRef<number | null>(null);
  const pollCancelledRef = useRef(false);

  useEffect(() => {
    try {
      window.localStorage.setItem(DEEP_RESEARCH_STORAGE_KEY, serializeSavedDossiers(savedDossiers));
    } catch {
      // Ignore storage quota restrictions
    }
  }, [savedDossiers]);

  useEffect(() => {
    if (incomingQuery.trim()) {
      setQuery(incomingQuery.trim());
      setFocusCategory('osint');
      setStatusNotice('Loaded OSINT target into Deep Research mission composer.');
      onClearIncomingQuery?.();
    }
  }, [incomingQuery, onClearIncomingQuery]);

  const stopPolling = () => {
    pollCancelledRef.current = true;
    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
      elapsedTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => stopPolling();
  }, []);

  const isRunning = phase === 'planning' || phase === 'researching';

  const startElapsedClock = () => {
    if (elapsedTimerRef.current !== null) {
      window.clearInterval(elapsedTimerRef.current);
    }
    setElapsedSec(0);
    elapsedTimerRef.current = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
  };

  const pollInteraction = (
    interactionId: string,
    targetPhase: 'planning' | 'researching',
    missionMeta: {
      query: string;
      focusCategory: ResearchFocusCategory;
      depth: ResearchDepth;
      createdAt: string;
    }
  ) => {
    pollCancelledRef.current = false;

    const executePoll = async () => {
      if (pollCancelledRef.current) return;
      try {
        const resp = await fetch(`/api/deep-research/${encodeURIComponent(interactionId)}`);
        const { data } = await safeReadJsonResponse<Record<string, any>>(resp);
        if (pollCancelledRef.current) return;

        if (!resp.ok || !data) {
          stopPolling();
          setPhase('failed');
          setErrorMessage(data?.error || `Deep Research status check failed (HTTP ${resp.status}).`);
          return;
        }

        if (Array.isArray(data.proofOfWork)) {
          setProofOfWork(data.proofOfWork);
        }
        if (Array.isArray(data.citations)) {
          setCitations(data.citations);
        }
        if (Array.isArray(data.visuals)) {
          setVisuals(data.visuals);
        }

        const status = String(data.status || '').toLowerCase();
        if (status === 'completed') {
          stopPolling();
          const fullText = typeof data.fullText === 'string' ? data.fullText : '';

          if (targetPhase === 'planning') {
            setPlanMarkdown(fullText);
            setPhase('plan-ready');
            setStatusNotice('Research plan compiled. Review, refine, or approve to begin full web investigation.');
            return;
          }

          setReportMarkdown(fullText);
          setPhase('completed');
          const completedAt = new Date().toISOString();
          const newDossier: SavedResearchDossier = {
            id: `dossier-${Date.now()}`,
            interactionId,
            query: missionMeta.query,
            focusCategory: missionMeta.focusCategory,
            depth: missionMeta.depth,
            createdAt: missionMeta.createdAt,
            completedAt,
            reportMarkdown: fullText,
            citations: Array.isArray(data.citations) ? data.citations : [],
            proofOfWork: Array.isArray(data.proofOfWork) ? data.proofOfWork : [],
            visuals: Array.isArray(data.visuals) ? data.visuals : [],
            followUps: [],
          };
          setSavedDossiers((prev) => [newDossier, ...prev].slice(0, 12));
          setSelectedDossierId(newDossier.id);
          setStatusNotice(
            `Compiled cited dossier (${newDossier.citations.length} verified source${
              newDossier.citations.length === 1 ? '' : 's'
            }).`
          );
          onEarnTrainingXp?.(
            `deep-research:${newDossier.id}`,
            25,
            'Completed autonomous Deep Research & OSINT dossier (+25 XP).'
          );
          return;
        }

        if (status === 'failed' || status === 'cancelled') {
          stopPolling();
          setPhase('failed');
          setErrorMessage(data.error || `Research run ended with status "${status}".`);
          return;
        }

        pollTimerRef.current = window.setTimeout(() => {
          void executePoll();
        }, 4500);
      } catch {
        if (pollCancelledRef.current) return;
        stopPolling();
        setPhase('failed');
        setErrorMessage('Network error while polling Deep Research progress.');
      }
    };

    pollTimerRef.current = window.setTimeout(() => {
      void executePoll();
    }, 3000);
  };

  const handleLaunchResearch = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (isRunning) return;

    const check = validateResearchQuery(query);
    if (!check.ok) {
      setErrorMessage(check.error);
      return;
    }

    stopPolling();
    setErrorMessage('');
    setStatusNotice('');
    setPlanMarkdown('');
    setReportMarkdown('');
    setProofOfWork([]);
    setCitations([]);
    setVisuals([]);
    setFollowUps([]);
    setSelectedDossierId(null);
    setActiveQueryLabel(check.cleaned);

    const nextPhase: 'planning' | 'researching' = collaborativePlanning ? 'planning' : 'researching';
    setPhase(nextPhase);
    startElapsedClock();

    const createdAt = new Date().toISOString();

    try {
      const resp = await fetch('/api/deep-research/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          query: check.cleaned,
          focusCategory,
          depth,
          toolScope,
          collaborativePlanning,
          includeVisualizations,
          companion: activeCompanion,
        }),
      });
      const { data } = await safeReadJsonResponse<Record<string, any>>(resp);
      if (data?.wallet) {
        onWalletUpdated?.(data.wallet as PublicAiWalletSnapshot);
      }

      if (!resp.ok || !data) {
        stopPolling();
        setPhase('failed');
        setErrorMessage(data?.error || `Could not launch Deep Research agent (HTTP ${resp.status}).`);
        if (data?.code === 'MONTHLY_COIN_LIMIT_REACHED') {
          const est = data?.pauseEstimate as
            | import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate
            | undefined;
          onOpenTokenStore?.('store', est ?? null);
        }
        return;
      }

      const newId = String(data.interactionId || '');
      if (!newId) {
        stopPolling();
        setPhase('failed');
        setErrorMessage('Server did not return a Deep Research interaction ID.');
        return;
      }

      setActiveInteractionId(newId);
      if (Array.isArray(data?.snapshot?.proofOfWork)) {
        setProofOfWork(data.snapshot.proofOfWork);
      }
      setStatusNotice(
        nextPhase === 'planning'
          ? 'Agent is drafting an editable research plan...'
          : 'Autonomous research agent investigating web sources...'
      );

      pollInteraction(newId, nextPhase, {
        query: check.cleaned,
        focusCategory,
        depth,
        createdAt,
      });
    } catch {
      stopPolling();
      setPhase('failed');
      setErrorMessage('Could not reach the PlatyPi Deep Research backend endpoint.');
    }
  };

  const handlePlanAction = async (action: 'refine' | 'approve') => {
    if (!activeInteractionId || isRunning) return;
    if (action === 'refine' && planFeedback.trim().length < 4) {
      setErrorMessage('Describe how you want the research plan adjusted before refining.');
      return;
    }

    setErrorMessage('');
    setStatusNotice('');
    const nextPhase: 'planning' | 'researching' = action === 'refine' ? 'planning' : 'researching';
    setPhase(nextPhase);
    startElapsedClock();

    try {
      const resp = await fetch('/api/deep-research/plan-action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previousInteractionId: activeInteractionId,
          action,
          feedback: planFeedback.trim(),
          depth,
          includeVisualizations,
        }),
      });
      const { data } = await safeReadJsonResponse<Record<string, any>>(resp);
      if (!resp.ok || !data) {
        stopPolling();
        setPhase('plan-ready');
        setErrorMessage(data?.error || `Failed to submit plan action (HTTP ${resp.status}).`);
        return;
      }

      // Dynamic Thread Continuation: ALWAYS switch to the new child interaction ID!
      const nextId = String(data.interactionId || '');
      if (!nextId) {
        stopPolling();
        setPhase('failed');
        setErrorMessage('Did not receive updated interaction ID for continued thread.');
        return;
      }

      setActiveInteractionId(nextId);
      setPlanFeedback('');
      setStatusNotice(
        action === 'refine'
          ? 'Refining research plan based on your direction...'
          : 'Plan approved — executing full multi-source investigation...'
      );

      pollInteraction(nextId, nextPhase, {
        query: activeQueryLabel || query,
        focusCategory,
        depth,
        createdAt: new Date().toISOString(),
      });
    } catch {
      stopPolling();
      setPhase('plan-ready');
      setErrorMessage('Network error submitting plan action.');
    }
  };

  const handleSendFollowUp = async (e: React.FormEvent) => {
    e.preventDefault();
    const question = followUpInput.trim();
    if (!question || !activeInteractionId || followUpBusy) return;

    const check = validateResearchQuery(question);
    if (!check.ok) {
      setFollowUpError(check.error);
      return;
    }

    setFollowUpBusy(true);
    setFollowUpError('');

    const userMsg: ResearchFollowUpMessage = {
      id: `fu-u-${Date.now()}`,
      role: 'user',
      text: check.cleaned,
      citations: [],
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setFollowUps((prev) => [...prev, userMsg]);
    setFollowUpInput('');

    try {
      const resp = await fetch('/api/deep-research/followup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          previousInteractionId: activeInteractionId,
          question: check.cleaned,
          companion: activeCompanion,
        }),
      });
      const { data } = await safeReadJsonResponse<Record<string, any>>(resp);
      if (data?.wallet) {
        onWalletUpdated?.(data.wallet as PublicAiWalletSnapshot);
      }
      if (!resp.ok || !data) {
        setFollowUpError(data?.error || `Follow-up interrogation failed (HTTP ${resp.status}).`);
        if (data?.code === 'MONTHLY_COIN_LIMIT_REACHED') {
          const est = data?.pauseEstimate as
            | import('../utils/urbanPoacherStoreLogic').BigBrainPauseEstimate
            | undefined;
          onOpenTokenStore?.('store', est ?? null);
        }
        return;
      }

      if (data.interactionId) {
        setActiveInteractionId(String(data.interactionId));
      }

      const agentMsg: ResearchFollowUpMessage = {
        id: `fu-a-${Date.now()}`,
        role: 'agent',
        text: String(data.answer || ''),
        citations: Array.isArray(data.citations) ? data.citations : [],
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setFollowUps((prev) => {
        const nextList = [...prev, agentMsg];
        if (selectedDossierId) {
          setSavedDossiers((dossiers) =>
            dossiers.map((d) =>
              d.id === selectedDossierId
                ? {
                    ...d,
                    interactionId: String(data.interactionId || d.interactionId),
                    followUps: nextList,
                  }
                : d
            )
          );
        }
        return nextList;
      });
    } catch {
      setFollowUpError('Could not reach the Deep Research follow-up endpoint.');
    } finally {
      setFollowUpBusy(false);
    }
  };

  const handleLoadDossier = (dossier: SavedResearchDossier) => {
    stopPolling();
    setSelectedDossierId(dossier.id);
    setActiveInteractionId(dossier.interactionId);
    setActiveQueryLabel(dossier.query);
    setQuery(dossier.query);
    setFocusCategory(dossier.focusCategory);
    setDepth(dossier.depth);
    setReportMarkdown(dossier.reportMarkdown);
    setCitations(dossier.citations);
    setProofOfWork(dossier.proofOfWork);
    setVisuals(dossier.visuals);
    setFollowUps(dossier.followUps);
    setPhase('completed');
    setErrorMessage('');
    setStatusNotice(`Loaded saved dossier from ${new Date(dossier.completedAt).toLocaleString()}.`);
  };

  const handleDeleteDossier = (id: string) => {
    setSavedDossiers((prev) => prev.filter((d) => d.id !== id));
    if (selectedDossierId === id) {
      setSelectedDossierId(null);
    }
  };

  const activeDossierForExport: SavedResearchDossier | null = reportMarkdown
    ? {
        id: selectedDossierId || `dossier-${Date.now()}`,
        interactionId: activeInteractionId || '',
        query: activeQueryLabel || query,
        focusCategory,
        depth,
        createdAt: new Date().toISOString(),
        completedAt: new Date().toISOString(),
        reportMarkdown,
        citations,
        proofOfWork,
        visuals: [],
        followUps,
      }
    : null;

  const handleCopyMarkdown = async () => {
    if (!activeDossierForExport) return;
    try {
      await navigator.clipboard.writeText(buildExportableMarkdownReport(activeDossierForExport));
      setCopiedReport(true);
      window.setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      // Ignore clipboard restriction
    }
  };

  const handleDownloadMarkdown = () => {
    if (!activeDossierForExport) return;
    const content = buildExportableMarkdownReport(activeDossierForExport);
    downloadTextFile(
      content,
      `platypi_research_${focusCategory}_${Date.now()}.md`,
      'text/markdown;charset=utf-8'
    );
  };

  const handleDownloadJson = () => {
    if (!activeDossierForExport) return;
    downloadTextFile(
      JSON.stringify(activeDossierForExport, null, 2),
      `platypi_research_${focusCategory}_${Date.now()}.json`,
      'application/json;charset=utf-8'
    );
  };

  const renderStepIcon = (kind: ProofOfWorkStep['kind']) => {
    if (kind === 'thought') return <Brain className="w-3.5 h-3.5 text-[#FDBA74] shrink-0" aria-hidden="true" />;
    if (kind === 'search') return <Search className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0" aria-hidden="true" />;
    if (kind === 'url') return <Link2 className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" aria-hidden="true" />;
    if (kind === 'code') return <Code2 className="w-3.5 h-3.5 text-[#C084FC] shrink-0" aria-hidden="true" />;
    return <FileText className="w-3.5 h-3.5 text-[#4ADE80] shrink-0" aria-hidden="true" />;
  };

  return (
    <div className="space-y-6" data-testid="deep-research-agent-panel">
      {/* Mission Briefing Composer */}
      <form
        onSubmit={(e) => void handleLaunchResearch(e)}
        className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-[#222D3A] pb-4">
          <div>
            <p className="text-xs font-mono text-[#5EEAD4]">
              Autonomous Web Investigation · OSINT &amp; CVE Intelligence
            </p>
            <h2 className="text-lg font-display font-bold text-[#F8FAFC] mt-0.5">
              PlatyPi Deep Research Agent
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#0B0F14] border border-[#222D3A] text-[#CBD5E1] font-mono tabular-nums">
              <Coins className="w-3.5 h-3.5 text-[#FDBA74]" aria-hidden="true" />
              {aiWallet
                ? `${aiWallet.freeCoinsRemaining} free + ${aiWallet.purchasedTokens} tokens`
                : '500 free coins'}
            </span>
            <div
              role="group"
              aria-label="Research depth mode"
              className="inline-flex items-center p-0.5 rounded-lg bg-[#0B0F14] border border-[#222D3A]"
            >
              <button
                type="button"
                aria-pressed={depth === 'standard'}
                onClick={() => setDepth('standard')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  depth === 'standard'
                    ? 'bg-[#1D2836] text-[#5EEAD4]'
                    : 'text-[#8A9DB2] hover:text-white'
                }`}
              >
                Fast Deep Research
              </button>
              <button
                type="button"
                aria-pressed={depth === 'max'}
                onClick={() => setDepth('max')}
                className={`px-2.5 py-1 rounded text-xs font-semibold transition-colors ${
                  depth === 'max'
                    ? 'bg-[#E65C2E] text-white'
                    : 'text-[#8A9DB2] hover:text-white'
                }`}
              >
                Max Exhaustive
              </button>
            </div>
          </div>
        </div>

        {/* Focus Category Selector */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
          {FOCUS_ORDER.map((cat) => {
            const meta = FOCUS_CATEGORY_META[cat];
            const active = focusCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                aria-pressed={active}
                onClick={() => setFocusCategory(cat)}
                className={`text-left p-3 rounded-lg border transition-colors ${
                  active
                    ? 'bg-[#17212C] border-[#14B8A6] text-[#F8FAFC]'
                    : 'bg-[#0B0F14] border-[#222D3A] text-[#9FB0C3] hover:border-[#334155]'
                }`}
              >
                <div className="text-xs font-semibold text-[#F8FAFC]">{meta.shortLabel}</div>
                <p className="text-[11px] text-[#8A9DB2] mt-0.5 line-clamp-2">{meta.description}</p>
              </button>
            );
          })}
        </div>

        {/* Query Input */}
        <div className="space-y-2">
          <label htmlFor="deep-research-query" className="text-xs font-semibold text-[#F8FAFC] block">
            Research Question, CVE, OSINT Target, or Complex Tech Situation
          </label>
          <textarea
            id="deep-research-query"
            rows={3}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (errorMessage) setErrorMessage('');
            }}
            placeholder='e.g. "Investigate CVE-2024-6387 across Debian/Kali/Parrot Linux, compare mitigation options, and cite primary advisories."'
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6] focus:ring-2 focus:ring-[#14B8A6]/20"
          />
        </div>

        {/* Mission Options Row */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex flex-wrap items-center gap-4 text-xs text-[#CBD5E1]">
            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={collaborativePlanning}
                onChange={(e) => setCollaborativePlanning(e.target.checked)}
                className="rounded border-[#334155] accent-[#14B8A6]"
              />
              <span>Review research plan first</span>
            </label>

            <label className="inline-flex items-center gap-2 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={includeVisualizations}
                onChange={(e) => setIncludeVisualizations(e.target.checked)}
                className="rounded border-[#334155] accent-[#14B8A6]"
              />
              <span>Include data charts</span>
            </label>

            <label className="inline-flex items-center gap-2">
              <span className="text-[#8A9DB2]">Sources:</span>
              <select
                aria-label="Research tool scope"
                value={toolScope}
                onChange={(e) => setToolScope(e.target.value as ResearchToolScope)}
                className="px-2.5 py-1 rounded-md bg-[#0B0F14] border border-[#2C3A4B] text-xs text-[#F8FAFC] focus:outline-none focus:border-[#14B8A6]"
              >
                <option value="all">Web Search + URL Context + Analysis</option>
                <option value="google_search">Web Search Only</option>
                <option value="url_context">Direct URL Context Only</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2">
            {isRunning && (
              <button
                type="button"
                onClick={() => {
                  stopPolling();
                  setPhase('idle');
                  setStatusNotice('Stopped polling active research run.');
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC]"
              >
                <Square className="w-3.5 h-3.5 text-[#F87171]" aria-hidden="true" />
                Stop Polling
              </button>
            )}
            <button
              type="submit"
              disabled={isRunning}
              data-testid="launch-deep-research-btn"
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-[#E65C2E] hover:bg-[#D14D20] disabled:opacity-60 text-white transition-colors whitespace-nowrap"
            >
              {isRunning ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Sparkles className="w-4 h-4" aria-hidden="true" />
              )}
              {phase === 'planning'
                ? 'Drafting Plan...'
                : phase === 'researching'
                ? 'Investigating Web...'
                : collaborativePlanning
                ? 'Draft Research Plan'
                : 'Launch Deep Research'}
            </button>
          </div>
        </div>

        {/* Preset Mission Launchers */}
        <div className="pt-3 border-t border-[#222D3A] space-y-2">
          <div className="text-[11px] font-mono uppercase tracking-wider text-[#8A9DB2]">
            Quick Research Templates
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
            {DEEP_RESEARCH_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => {
                  setQuery(preset.query);
                  setFocusCategory(preset.focusCategory);
                  setDepth(preset.depth);
                  setErrorMessage('');
                }}
                className="text-left px-3 py-2 rounded-lg border border-[#222D3A] bg-[#0B0F14] hover:border-[#14B8A6]/60 transition-colors"
              >
                <div className="text-xs font-semibold text-[#F8FAFC]">{preset.label}</div>
                <div className="text-[11px] text-[#8A9DB2] mt-0.5 line-clamp-2">{preset.summary}</div>
              </button>
            ))}
          </div>
        </div>

        {errorMessage && (
          <div
            role="alert"
            data-testid="deep-research-error"
            className="flex items-start gap-2.5 p-3.5 rounded-lg bg-[#1C120D] border border-[#E65C2E]/45 text-xs text-[#FDBA74]"
          >
            <AlertTriangle className="w-4 h-4 text-[#E65C2E] shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {statusNotice && !errorMessage && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 p-3 rounded-lg bg-[#0B1C1B] border border-[#14B8A6]/35 text-xs text-[#CCFBF1]"
          >
            <span className="inline-flex items-center gap-2">
              {isRunning ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4]" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
              )}
              {statusNotice}
            </span>
            {isRunning && (
              <span className="inline-flex items-center gap-1 font-mono text-[#5EEAD4] tabular-nums shrink-0">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {formatElapsed(elapsedSec)}
              </span>
            )}
          </div>
        )}
      </form>

      {/* Dynamic Proof of Work (Live Agent Progress, Thoughts, Searches, URL Reads) */}
      {(isRunning || proofOfWork.length > 0) && (
        <div
          data-testid="deep-research-proof-of-work"
          className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Brain className="w-4 h-4 text-[#5EEAD4]" aria-hidden="true" />
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                Live Investigation Trace ({proofOfWork.length} step{proofOfWork.length === 1 ? '' : 's'})
              </h3>
            </div>
            <span className="text-xs font-mono text-[#8A9DB2] tabular-nums">
              {isRunning
                ? `Active · ${formatElapsed(elapsedSec)} · ${citations.length} source${
                    citations.length === 1 ? '' : 's'
                  } discovered`
                : `Finished · ${citations.length} cited source${citations.length === 1 ? '' : 's'}`}
            </span>
          </div>

          {proofOfWork.length === 0 && isRunning ? (
            <div className="flex items-center gap-2.5 px-3.5 py-3 rounded-lg bg-[#0B0F14] border border-[#222D3A] text-xs text-[#9FB0C3]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#5EEAD4]" aria-hidden="true" />
              <span>Initializing multi-step web search and source synthesis...</span>
            </div>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {proofOfWork.map((step) => (
                <div
                  key={step.id}
                  className="flex items-start gap-2.5 px-3 py-2 rounded-lg bg-[#0B0F14] border border-[#1E293B] text-xs"
                >
                  <div className="mt-0.5">{renderStepIcon(step.kind)}</div>
                  <div className="min-w-0 flex-1 space-y-0.5">
                    <div className="font-semibold text-[#F8FAFC]">{step.label}</div>
                    <p className="text-[#9FB0C3] break-words leading-relaxed">{step.detail}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Collaborative Plan Approval Card */}
      {phase === 'plan-ready' && planMarkdown && (
        <div
          data-testid="deep-research-plan-review"
          className="bg-[#11161D] border border-[#14B8A6]/45 rounded-xl p-6 space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#222D3A] pb-3">
            <div>
              <p className="text-xs font-mono text-[#5EEAD4]">Collaborative Plan Ready</p>
              <h3 className="text-base font-display font-bold text-[#F8FAFC] mt-0.5">
                Review Investigation Plan Before Execution
              </h3>
            </div>
            <button
              type="button"
              onClick={() => void handlePlanAction('approve')}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] text-[#041412] transition-colors"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              Approve &amp; Execute Full Research
            </button>
          </div>

          <div className="rounded-lg bg-[#0B0F14] border border-[#222D3A] p-4 max-h-96 overflow-y-auto">
            <SafeMarkdownReport markdown={planMarkdown} />
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <label htmlFor="plan-feedback-input" className="sr-only">
              Adjust research plan scope
            </label>
            <input
              id="plan-feedback-input"
              type="text"
              value={planFeedback}
              onChange={(e) => setPlanFeedback(e.target.value)}
              placeholder='Optional adjustments, e.g. "Focus more on Kali/Termux detection checks and CVE patch versions"'
              className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
            />
            <button
              type="button"
              onClick={() => void handlePlanAction('refine')}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC] whitespace-nowrap"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
              Refine Plan
            </button>
          </div>
        </div>
      )}

      {/* Main Grid: Compiled Cited Dossier (Left) + Verified Citations & Saved Archive (Right) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 space-y-6">
          {reportMarkdown ? (
            <div
              data-testid="deep-research-report-view"
              className="bg-[#11161D] border border-[#24303D] rounded-xl p-6 space-y-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#222D3A] pb-4">
                <div className="space-y-1 min-w-0 flex-1">
                  <p className="text-xs font-mono text-[#5EEAD4]">
                    {FOCUS_CATEGORY_META[focusCategory].label} ·{' '}
                    {depth === 'max' ? 'Deep Research Max' : 'Deep Research'} · {citations.length}{' '}
                    Sources
                  </p>
                  <h3 className="text-base font-display font-bold text-[#F8FAFC] break-words">
                    {activeQueryLabel || query}
                  </h3>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyMarkdown()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC]"
                  >
                    {copiedReport ? (
                      <Check className="w-3.5 h-3.5 text-[#4ADE80]" aria-hidden="true" />
                    ) : (
                      <Copy className="w-3.5 h-3.5 text-[#5EEAD4]" aria-hidden="true" />
                    )}
                    {copiedReport ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadMarkdown}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC]"
                  >
                    <Download className="w-3.5 h-3.5 text-[#14B8A6]" aria-hidden="true" />
                    Export .md
                  </button>
                  <button
                    type="button"
                    onClick={handleDownloadJson}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg border border-[#334155] bg-[#161E28] hover:bg-[#1E2A38] text-[#F8FAFC]"
                  >
                    <FileText className="w-3.5 h-3.5 text-[#FDBA74]" aria-hidden="true" />
                    JSON
                  </button>
                  {onDispatchToStudio && (
                    <button
                      type="button"
                      onClick={() =>
                        onDispatchToStudio(
                          `Build a read-only defensive diagnostic script based on this research finding: ${activeQueryLabel || query}`
                        )
                      }
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold rounded-lg bg-[#14B8A6]/15 border border-[#14B8A6]/40 text-[#5EEAD4] hover:bg-[#14B8A6]/25"
                    >
                      Script Studio
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {visuals.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {visuals.map((vis, idx) => (
                    <figure
                      key={idx}
                      className="rounded-lg bg-[#0B0F14] border border-[#222D3A] p-3 space-y-2"
                    >
                      <img
                        src={`data:${vis.mimeType};base64,${vis.dataBase64}`}
                        alt={vis.caption}
                        className="w-full h-auto rounded border border-[#1E293B]"
                      />
                      <figcaption className="text-[11px] font-mono text-[#8A9DB2]">
                        {vis.caption}
                      </figcaption>
                    </figure>
                  ))}
                </div>
              )}

              <SafeMarkdownReport markdown={reportMarkdown} />

              {/* Threaded Follow-Up Interrogation */}
              {activeInteractionId && (
                <div className="pt-5 border-t border-[#222D3A] space-y-3">
                  <h4 className="text-xs font-mono uppercase tracking-wider text-[#5EEAD4]">
                    Follow-Up Analysis Thread
                  </h4>

                  {followUps.length > 0 && (
                    <div className="space-y-3">
                      {followUps.map((msg) => (
                        <div
                          key={msg.id}
                          className={`rounded-lg p-3.5 border text-xs space-y-2 ${
                            msg.role === 'user'
                              ? 'bg-[#17212C] border-[#2C3A4B] text-[#F8FAFC]'
                              : 'bg-[#0B0F14] border-[#14B8A6]/35 text-[#CBD5E1]'
                          }`}
                        >
                          <div className="flex items-center justify-between text-[11px] font-mono text-[#8A9DB2]">
                            <span>
                              {msg.role === 'user' ? 'Operator Follow-Up' : 'PlatyPi Research Analyst'}
                            </span>
                            <span>{msg.timestamp}</span>
                          </div>
                          {msg.role === 'user' ? (
                            <p className="text-xs text-[#F8FAFC]">{msg.text}</p>
                          ) : (
                            <SafeMarkdownReport markdown={msg.text} />
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {followUpError && (
                    <div className="p-2.5 rounded-lg bg-[#1C120D] border border-[#E65C2E]/40 text-xs text-[#FDBA74]">
                      {followUpError}
                    </div>
                  )}

                  <form onSubmit={(e) => void handleSendFollowUp(e)} className="flex gap-2">
                    <label htmlFor="deep-research-followup" className="sr-only">
                      Ask a follow-up question about this research report
                    </label>
                    <input
                      id="deep-research-followup"
                      type="text"
                      value={followUpInput}
                      onChange={(e) => {
                        setFollowUpInput(e.target.value);
                        if (followUpError) setFollowUpError('');
                      }}
                      placeholder="Ask a follow-up question to drill deeper into a CVE, mitigation, or cited source..."
                      className="flex-1 px-3.5 py-2 text-xs rounded-lg border border-[#2C3A4B] bg-[#0B0F14] text-[#F8FAFC] placeholder:text-[#64748B] focus:outline-none focus:border-[#14B8A6]"
                    />
                    <button
                      type="submit"
                      disabled={followUpBusy || !followUpInput.trim()}
                      className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg bg-[#14B8A6] hover:bg-[#0D9488] disabled:opacity-50 text-[#041412] whitespace-nowrap"
                    >
                      {followUpBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                      ) : (
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      Ask Follow-Up
                    </button>
                  </form>
                </div>
              )}
            </div>
          ) : (
            <div className="bg-[#11161D] border border-[#24303D] rounded-xl p-8 text-center space-y-2">
              <BookOpen className="w-7 h-7 text-[#5EEAD4] mx-auto" aria-hidden="true" />
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                Ready for Autonomous Investigation
              </h3>
              <p className="text-xs text-[#8A9DB2] max-w-md mx-auto">
                Pick a template above or describe a CVE, OSINT question, wireless protocol, or complex systems problem to generate a cited technical dossier.
              </p>
            </div>
          )}
        </div>

        {/* Right Rail: Verified Citations & Saved Dossiers */}
        <div className="lg:col-span-4 space-y-6">
          {/* Citations Card */}
          <div
            data-testid="deep-research-citations"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC] inline-flex items-center gap-1.5">
                <Globe className="w-4 h-4 text-[#5EEAD4]" aria-hidden="true" />
                Verified Sources
              </h3>
              <span className="text-xs font-mono text-[#8A9DB2] tabular-nums">
                {citations.length}
              </span>
            </div>

            {citations.length === 0 ? (
              <p className="text-xs text-[#8A9DB2]">
                Source links discovered and cited during web research will appear here.
              </p>
            ) : (
              <ul className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {citations.map((cit, idx) => (
                  <li key={cit.url}>
                    <a
                      href={cit.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="block p-2.5 rounded-lg bg-[#0B0F14] border border-[#222D3A] hover:border-[#14B8A6]/60 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-medium text-[#F8FAFC] line-clamp-2">
                          {idx + 1}. {cit.title}
                        </span>
                        <ExternalLink
                          className="w-3.5 h-3.5 text-[#5EEAD4] shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                      </div>
                      <span className="text-[11px] font-mono text-[#8A9DB2] block mt-1 truncate">
                        {cit.domain}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Saved Dossiers Archive */}
          <div
            data-testid="deep-research-archive"
            className="bg-[#11161D] border border-[#24303D] rounded-xl p-5 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-display font-semibold text-[#F8FAFC]">
                Saved Research Dossiers
              </h3>
              <span className="text-xs font-mono text-[#8A9DB2] tabular-nums">
                {savedDossiers.length}
              </span>
            </div>

            {savedDossiers.length === 0 ? (
              <p className="text-xs text-[#8A9DB2]">
                Completed reports are stored locally in your browser for offline reference and USB export.
              </p>
            ) : (
              <div className="space-y-2 max-h-80 overflow-y-auto pr-1">
                {savedDossiers.map((item) => {
                  const active = selectedDossierId === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`rounded-lg border p-3 space-y-1.5 transition-colors ${
                        active
                          ? 'bg-[#17212C] border-[#14B8A6]'
                          : 'bg-[#0B0F14] border-[#222D3A] hover:border-[#334155]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleLoadDossier(item)}
                          className="text-left text-xs font-semibold text-[#F8FAFC] hover:text-[#5EEAD4] line-clamp-2 flex-1"
                        >
                          {item.query}
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete saved dossier ${item.query.slice(0, 30)}`}
                          onClick={() => handleDeleteDossier(item.id)}
                          className="p-1 text-[#64748B] hover:text-[#F87171] shrink-0"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-[#8A9DB2]">
                        <span>{FOCUS_CATEGORY_META[item.focusCategory]?.shortLabel}</span>
                        <span>{item.citations.length} sources</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
