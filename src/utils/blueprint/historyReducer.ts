import type { BlueprintDocument } from '../../types/blueprint';

export const MAX_BLUEPRINT_HISTORY_STEPS = 50;

export interface BlueprintHistoryState {
  past: BlueprintDocument[];
  present: BlueprintDocument;
  future: BlueprintDocument[];
}

export type BlueprintHistoryAction =
  | { type: 'COMMIT'; next: BlueprintDocument }
  | { type: 'REPLACE'; next: BlueprintDocument }
  | {
      type: 'SYNC_META';
      patch: Partial<Pick<BlueprintDocument, 'linkedModuleId' | 'name' | 'description' | 'updatedAt'>>;
    }
  | { type: 'UNDO' }
  | { type: 'REDO' };

export function createBlueprintHistoryState(
  initial: BlueprintDocument,
): BlueprintHistoryState {
  return {
    past: [],
    present: initial,
    future: [],
  };
}

export function blueprintHistoryReducer(
  state: BlueprintHistoryState,
  action: BlueprintHistoryAction,
): BlueprintHistoryState {
  switch (action.type) {
    case 'REPLACE':
      return {
        past: [],
        present: action.next,
        future: [],
      };
    case 'SYNC_META':
      return {
        ...state,
        present: {
          ...state.present,
          ...action.patch,
        },
      };
    case 'COMMIT': {
      if (action.next === state.present) return state;
      const nextPast = [...state.past, state.present];
      if (nextPast.length > MAX_BLUEPRINT_HISTORY_STEPS) {
        nextPast.splice(0, nextPast.length - MAX_BLUEPRINT_HISTORY_STEPS);
      }
      return {
        past: nextPast,
        present: { ...action.next, updatedAt: Date.now() },
        future: [],
      };
    }
    case 'UNDO': {
      if (state.past.length === 0) return state;
      const previous = state.past[state.past.length - 1];
      const nextPast = state.past.slice(0, -1);
      return {
        past: nextPast,
        present: previous,
        future: [state.present, ...state.future].slice(0, MAX_BLUEPRINT_HISTORY_STEPS),
      };
    }
    case 'REDO': {
      if (state.future.length === 0) return state;
      const [nextPresent, ...restFuture] = state.future;
      return {
        past: [...state.past, state.present].slice(-MAX_BLUEPRINT_HISTORY_STEPS),
        present: nextPresent,
        future: restFuture,
      };
    }
    default:
      return state;
  }
}
