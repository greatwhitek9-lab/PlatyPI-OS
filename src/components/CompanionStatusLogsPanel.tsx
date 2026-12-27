import React, { useMemo, useState } from 'react';
import { ScrollText } from 'lucide-react';
import type { CaptureRecord, CompanionId, DefenseEvent } from '../data/seedData';
import type { OperationTallyReceipt } from '../utils/fieldOperationsEngine';
import type { Pi5RuntimeTelemetrySnapshot } from '../utils/pi5StandaloneFramework';
import {
  buildCompanionStatusLogs,
  type StatusLogFilter,
  type StatusLogSeverity,
} from '../utils/portableDashboardEngine';
import type { SkillRunRecord } from '../utils/tamagotchiEngine';

export interface CompanionStatusLogsPanelProps {
  companionId: CompanionId;
  companionName: string;
  recentLog: string;
  telemetry: Pi5RuntimeTelemetrySnapshot | null;
  skillRuns: SkillRunRecord[];
  operationReceipts: OperationTallyReceipt[];
  captures: CaptureRecord[];
  events: DefenseEvent[];
}

const FILTER_OPTIONS: ReadonlyArray<{ id: StatusLogFilter; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'ops', label: 'Ops' },
  { id: 'signals', label: 'Signals' },
  { id: 'system', label: 'System' },
];

const SEVERITY_TEXT_CLASS: Record<StatusLogSeverity, string> = {
  nominal: 'text-[#4ADE80]',
  info: 'text-[#5EEAD4]',
  advisory: 'text-[#FDBA74]',
};

const SEVERITY_LABEL: Record<StatusLogSeverity, string> = {
  nominal: 'Nominal',
  info: 'Info',
  advisory: 'Advisory',
};

export const CompanionStatusLogsPanel: React.FC<CompanionStatusLogsPanelProps> = ({
  companionId,
  companionName,
  recentLog,
  telemetry,
  skillRuns,
  operationReceipts,
  captures,
  events,
}) => {
  const [filter, setFilter] = useState<StatusLogFilter>('all');

  const logs = useMemo(
    () =>
      buildCompanionStatusLogs({
        companionId,
        companionName,
        recentLog,
        telemetry,
        skillRuns,
        operationReceipts,
        captures,
        events,
        filter,
        limit: 8,
      }),
    [companionId, companionName, recentLog, telemetry, skillRuns, operationReceipts, captures, events, filter]
  );

  return (
    <section
      aria-label={`${companionName} Status Logs`}
      data-testid="companion-status-logs"
      className="bg-[#11161D] border border-[#24303D] rounded-xl overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-[#222D3A] flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-0.5">
          <div className="flex items-center gap-2">
            <ScrollText className="w-4 h-4 text-[#14B8A6] shrink-0" aria-hidden="true" />
            <h2 className="text-sm font-display font-semibold text-[#F8FAFC] truncate">
              Status Logs
            </h2>
          </div>
          <p className="text-xs text-[#8A9DB2] tabular-nums truncate">
            {companionName} · {logs.length} active {logs.length === 1 ? 'entry' : 'entries'}
          </p>
        </div>

        <div
          role="group"
          aria-label="Filter status logs"
          className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#0B0F14] border border-[#222D3A]"
        >
          {FILTER_OPTIONS.map((opt) => {
            const active = filter === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                data-testid={`status-log-filter-${opt.id}`}
                aria-pressed={active}
                onClick={() => setFilter(opt.id)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#1D2836] text-[#F8FAFC] font-semibold'
                    : 'text-[#8A9DB2] hover:text-white'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {logs.length > 0 ? (
        <ul className="divide-y divide-[#1E2936]" data-testid="status-logs-list">
          {logs.map((entry) => (
            <li key={entry.id} className="px-5 py-3 space-y-1 hover:bg-[#141B24] transition-colors">
              <div className="flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                <div className="flex items-center gap-2 min-w-0 truncate">
                  <span className="text-[#94A3B8] shrink-0">{entry.timestamp}</span>
                  <span className="text-[#475569]" aria-hidden="true">·</span>
                  <span className="text-[#CBD5E1] truncate">{entry.source}</span>
                </div>
                <span className={`shrink-0 ${SEVERITY_TEXT_CLASS[entry.severity]}`}>
                  {SEVERITY_LABEL[entry.severity]}
                </span>
              </div>
              <p className="text-xs font-medium text-[#F8FAFC] leading-snug">
                {entry.message}
              </p>
              {entry.detail && (
                <p className="text-[11px] text-[#8A9DB2] leading-snug truncate">
                  {entry.detail}
                </p>
              )}
            </li>
          ))}
        </ul>
      ) : (
        <div className="px-5 py-6 text-center space-y-2.5" data-testid="status-logs-empty">
          <p className="text-xs text-[#9FB0C3]">
            No {filter} entries recorded for {companionName} yet. Run an operation or reset the log filter.
          </p>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className="inline-flex items-center justify-center min-h-[40px] px-3.5 py-1.5 rounded-lg bg-[#17202B] hover:bg-[#223041] border border-[#2B3848] text-xs font-semibold text-[#F8FAFC] transition-colors cursor-pointer"
          >
            Show All Logs
          </button>
        </div>
      )}
    </section>
  );
};
