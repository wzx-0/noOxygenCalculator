import type React from 'react';
import type { UserCustomModule } from '../types/oni';

export const MAX_MODULE_HISTORY = 50;

export interface ModuleHistoryState {
  present: UserCustomModule[];
  past: UserCustomModule[][];
  future: UserCustomModule[][];
  activeId: string;
}

export type ModuleHistoryAction =
  | { type: 'update'; updater: React.SetStateAction<UserCustomModule[]> }
  | { type: 'replace_reset'; modules: UserCustomModule[]; activeId?: string }
  | { type: 'select'; activeId: string }
  | { type: 'undo' }
  | { type: 'redo' };

export function createInitialModuleHistoryState(
  modules: UserCustomModule[],
  activeId: string,
): ModuleHistoryState {
  const validActive =
    activeId && modules.some((m) => m.id === activeId) ? activeId : modules[0]?.id ?? '';
  return {
    present: modules,
    past: [],
    future: [],
    activeId: validActive,
  };
}

function resolveActiveId(modules: UserCustomModule[], currentActiveId: string): string {
  if (modules.length === 0) return currentActiveId;
  return modules.some((m) => m.id === currentActiveId) ? currentActiveId : modules[0].id;
}

/**
 * Pure, atomic reducer for Workbench customModules + 50-step Undo/Redo history.
 * Safe under React 19 StrictMode and concurrent transitions (zero ref mutations or nested setStates).
 */
export function moduleHistoryReducer(
  state: ModuleHistoryState,
  action: ModuleHistoryAction,
): ModuleHistoryState {
  switch (action.type) {
    case 'update': {
      const next =
        typeof action.updater === 'function'
          ? (action.updater as (prev: UserCustomModule[]) => UserCustomModule[])(state.present)
          : action.updater;
      if (next === state.present) return state;
      const nextPast =
        state.past.length >= MAX_MODULE_HISTORY
          ? [...state.past.slice(-(MAX_MODULE_HISTORY - 1)), state.present]
          : [...state.past, state.present];
      return {
        present: next,
        past: nextPast,
        future: [],
        activeId: resolveActiveId(next, state.activeId),
      };
    }
    case 'replace_reset': {
      const desired = action.activeId ?? state.activeId;
      return {
        present: action.modules,
        past: [],
        future: [],
        activeId: resolveActiveId(action.modules, desired),
      };
    }
    case 'select': {
      if (action.activeId === state.activeId) return state;
      return {
        ...state,
        activeId: action.activeId,
      };
    }
    case 'undo': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      const nextFuture =
        state.future.length >= MAX_MODULE_HISTORY
          ? [...state.future.slice(-(MAX_MODULE_HISTORY - 1)), state.present]
          : [...state.future, state.present];
      return {
        present: previous,
        past: nextPast,
        future: nextFuture,
        activeId: resolveActiveId(previous, state.activeId),
      };
    }
    case 'redo': {
      if (state.future.length === 0) return state;
      const next = state.future[state.future.length - 1];
      const nextFuture = state.future.slice(0, -1);
      const nextPast =
        state.past.length >= MAX_MODULE_HISTORY
          ? [...state.past.slice(-(MAX_MODULE_HISTORY - 1)), state.present]
          : [...state.past, state.present];
      return {
        present: next,
        past: nextPast,
        future: nextFuture,
        activeId: resolveActiveId(next, state.activeId),
      };
    }
    default:
      return state;
  }
}
