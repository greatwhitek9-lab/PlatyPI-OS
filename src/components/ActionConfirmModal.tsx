import React from 'react';
import { AlertTriangle, RotateCcw, ShieldAlert, X } from 'lucide-react';

export interface PendingActionConfirmation {
  title: string;
  actionKindLabel: 'System Configuration Change' | 'Filesystem Write' | 'External Network Call' | 'External Tool / Script';
  summary: string;
  expectedImpact: string;
  reversible: boolean;
  rollbackHint?: string;
  confirmLabel?: string;
  onConfirm: () => void | Promise<void>;
}

interface ActionConfirmModalProps {
  pending: PendingActionConfirmation | null;
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export const ActionConfirmModal: React.FC<ActionConfirmModalProps> = ({
  pending,
  busy = false,
  onCancel,
  onConfirm,
}) => {
  if (!pending) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="action-confirm-title"
    >
      <div className="w-full max-w-lg rounded-xl border border-slate-700 bg-slate-900 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-3 border-b border-slate-800 px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 rounded-lg border border-amber-500/40 bg-amber-500/10 p-2 text-amber-300">
              <ShieldAlert className="h-5 w-5" />
            </div>
            <div>
              <p className="font-mono text-[11px] uppercase tracking-wider text-amber-300">
                Explicit Confirmation Required · {pending.actionKindLabel}
              </p>
              <h2 id="action-confirm-title" className="mt-0.5 text-base font-semibold text-white">
                {pending.title}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Cancel action"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3 px-5 py-4 text-sm text-slate-300">
          <p className="leading-relaxed">{pending.summary}</p>

          <div className="rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
            <div className="font-mono uppercase tracking-wider text-slate-400">Expected Impact</div>
            <p className="mt-1 text-slate-200">{pending.expectedImpact}</p>
          </div>

          <div className="flex items-start gap-2 rounded-lg border border-slate-800 bg-slate-950/70 p-3 text-xs">
            {pending.reversible ? (
              <RotateCcw className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
            ) : (
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
            )}
            <div>
              <div className="font-mono uppercase tracking-wider text-slate-400">
                {pending.reversible ? 'Reversible Change' : 'Permanent Change'}
              </div>
              <p className="mt-0.5 text-slate-200">
                {pending.rollbackHint ||
                  (pending.reversible
                    ? 'You can revert or roll back this operation from the System Control Center.'
                    : 'This operation cannot be undone automatically.')}
              </p>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-slate-800 px-5 py-3.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-lg border border-slate-700 bg-slate-800 px-4 py-2 text-xs font-medium text-slate-200 hover:bg-slate-700 disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="rounded-lg bg-emerald-500 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-emerald-400 disabled:opacity-50"
          >
            {busy ? 'Applying…' : pending.confirmLabel || 'Approve & Continue'}
          </button>
        </div>
      </div>
    </div>
  );
};
