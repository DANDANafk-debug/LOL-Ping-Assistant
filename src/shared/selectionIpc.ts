import type { AiSignalId } from './aiAssistant';
import type { SelectionPoint, SelectionRect } from './aiSelection';

export const SELECTION_CH = {
  config: 'selection:config',
  start: 'selection:start',
  move: 'selection:move',
  wheel: 'selection:wheel',
  reset: 'selection:reset',
  pick: 'selection:pick',
  cancel: 'selection:cancel',
} as const;

export interface SelectionOverlayConfig {
  wheelSizePx: number;
  colourblindPings: boolean;
  volume: number;
  muted: boolean;
  tickSound: boolean;
  labels: Record<AiSignalId, string>;
  centerTitle: string;
  selectionHint: string;
  wheelHint: string;
}

export interface SelectionStartPayload {
  point: SelectionPoint;
  viewport: { width: number; height: number };
}

export interface SelectionMovePayload {
  point: SelectionPoint;
}

export interface SelectionWheelPayload {
  rect: SelectionRect;
  wheelCenter: SelectionPoint;
}

export interface SelectionApi {
  onConfig(cb: (cfg: SelectionOverlayConfig) => void): () => void;
  onStart(cb: (payload: SelectionStartPayload) => void): () => void;
  onMove(cb: (payload: SelectionMovePayload) => void): () => void;
  onWheel(cb: (payload: SelectionWheelPayload) => void): () => void;
  onReset(cb: () => void): () => void;
  pick(signalId: AiSignalId): void;
  cancel(): void;
}
