/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/**
 * Wire protocol between main thread and worker.
 *
 * Each command from main → worker carries a numeric `seq` so the worker can
 * acknowledge with a matching response.
 */

/** Encoded SlotMap key. 0 means "invalid / not found". */
export type EncodedNodeId = bigint;

export type EngineCommand =
  | { type: 'init'; canvas: OffscreenCanvas; rootText: string }
  | { type: 'add-child'; parent: EncodedNodeId; text: string }
  | { type: 'layout' }
  | { type: 'hit-test'; x: number; y: number }
  | { type: 'render' }
  | { type: 'resize'; width: number; height: number }
  | { type: 'set-text'; id: EncodedNodeId; text: string }
  | { type: 'select-node'; id: EncodedNodeId }
  | { type: 'deselect-node' }
  | { type: 'delete-node'; id: EncodedNodeId }
  | { type: 'build-tree'; rootText: string; items: { parentIdx: number; text: string }[] }
  /** Pan: x/y are absolute values in physical pixels (not deltas). */
  | { type: 'pan-canvas'; x: number; y: number }
  | { type: 'zoom-canvas'; scale: number; centerX?: number; centerY?: number }
  | { type: 'reset-canvas' }
  | { type: 'destroy' };

export type EngineEvent =
  | { type: 'ready'; rootId: EncodedNodeId }
  | { type: 'child-added'; id: EncodedNodeId }
  | { type: 'layout-done'; bbox: [number, number, number, number] }
  | { type: 'hit-result'; id: EncodedNodeId }
  | { type: 'text-updated'; id: EncodedNodeId }
  | { type: 'node-selected'; id: EncodedNodeId }
  | { type: 'node-deselected' }
  | { type: 'node-deleted'; id: EncodedNodeId }
  | { type: 'tree-built'; count: number }
  | { type: 'canvas-panned'; dx: number; dy: number }
  | { type: 'canvas-zoomed'; scale: number }
  | { type: 'rendered'; frame: number }
  | { type: 'error'; message: string };

export interface MainToWorkerMessage {
  seq: number;
  cmd: EngineCommand;
}

export interface WorkerToMainMessage {
  seq: number;
  evt: EngineEvent;
}
