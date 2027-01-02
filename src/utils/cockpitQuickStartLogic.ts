export const PLATYPI_QUICK_START_STORAGE_KEY = 'platypi_cockpit_quick_start_v1';

export type QuickStartStepId = 'pi5-touch' | 'drivers-check' | 'token-store' | 'guide-wiki';

export interface CockpitQuickStartState {
  dismissed: boolean;
  completedStepIds: QuickStartStepId[];
}

export const QUICK_START_STEP_IDS: readonly QuickStartStepId[] = [
  'pi5-touch',
  'drivers-check',
  'token-store',
  'guide-wiki',
] as const;

export function createDefaultQuickStartState(): CockpitQuickStartState {
  return {
    dismissed: false,
    completedStepIds: [],
  };
}

export function normalizeQuickStartState(raw: unknown): CockpitQuickStartState {
  if (!raw || typeof raw !== 'object') {
    return createDefaultQuickStartState();
  }
  const obj = raw as Record<string, unknown>;
  const validSet = new Set<string>(QUICK_START_STEP_IDS);
  const completed: QuickStartStepId[] = [];
  if (Array.isArray(obj.completedStepIds)) {
    for (const item of obj.completedStepIds) {
      if (typeof item === 'string' && validSet.has(item) && !completed.includes(item as QuickStartStepId)) {
        completed.push(item as QuickStartStepId);
      }
    }
  }
  return {
    dismissed: Boolean(obj.dismissed),
    completedStepIds: completed,
  };
}

export function markQuickStartStepDone(
  state: CockpitQuickStartState,
  stepId: QuickStartStepId
): CockpitQuickStartState {
  if (state.completedStepIds.includes(stepId)) {
    return state;
  }
  return {
    ...state,
    completedStepIds: [...state.completedStepIds, stepId],
  };
}

export function toggleQuickStartStep(
  state: CockpitQuickStartState,
  stepId: QuickStartStepId
): CockpitQuickStartState {
  if (state.completedStepIds.includes(stepId)) {
    return {
      ...state,
      completedStepIds: state.completedStepIds.filter((id) => id !== stepId),
    };
  }
  return {
    ...state,
    completedStepIds: [...state.completedStepIds, stepId],
  };
}

export function getQuickStartProgress(state: CockpitQuickStartState): {
  completed: number;
  total: number;
  percent: number;
  allComplete: boolean;
} {
  const total = QUICK_START_STEP_IDS.length;
  const completed = state.completedStepIds.length;
  return {
    completed,
    total,
    percent: Math.round((completed / Math.max(1, total)) * 100),
    allComplete: completed >= total,
  };
}

export function loadQuickStartState(storage?: Pick<Storage, 'getItem'>): CockpitQuickStartState {
  try {
    const target =
      storage ??
      (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    if (!target) return createDefaultQuickStartState();
    const raw = target.getItem(PLATYPI_QUICK_START_STORAGE_KEY);
    if (!raw) return createDefaultQuickStartState();
    return normalizeQuickStartState(JSON.parse(raw));
  } catch {
    return createDefaultQuickStartState();
  }
}

export function saveQuickStartState(
  state: CockpitQuickStartState,
  storage?: Pick<Storage, 'setItem'>
): void {
  try {
    const target =
      storage ??
      (typeof window !== 'undefined' && window.localStorage ? window.localStorage : null);
    if (!target) return;
    target.setItem(PLATYPI_QUICK_START_STORAGE_KEY, JSON.stringify(normalizeQuickStartState(state)));
  } catch {
    // Ignore storage quota or SecurityError in strict iframe contexts
  }
}
