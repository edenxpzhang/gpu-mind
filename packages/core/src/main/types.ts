/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
import type { EncodedNodeId } from '../protocol';

export interface GPUMindOptions {
  /** The host element. A `<canvas>` will be created and appended. */
  container: HTMLElement;
  /** Initial root node text. Defaults to "Central Topic". */
  rootText?: string;
  /** Device pixel ratio override. Defaults to `window.devicePixelRatio`. */
  dpr?: number;
  /** Enable drag to pan canvas. Defaults to true. */
  enablePan?: boolean;
  /** Enable mouse wheel zoom. Defaults to true. */
  enableZoom?: boolean;
  /** Initial zoom scale. Defaults to 1.0. */
  initialScale?: number;
  /** Minimum zoom scale. Defaults to 0.1. */
  minScale?: number;
  /** Maximum zoom scale. Defaults to 5.0. */
  maxScale?: number;
}

export interface NodeHandle {
  readonly id: EncodedNodeId;
}

export interface CanvasState {
  /** Current zoom scale */
  scale: number;
  /** Canvas pan offset X */
  offsetX: number;
  /** Canvas pan offset Y */
  offsetY: number;
  /** Currently selected node ID */
  selectedNodeId: EncodedNodeId | null;
  /** Viewport width */
  width: number;
  /** Viewport height */
  height: number;
}

export interface NodeInfo {
  id: EncodedNodeId;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  isSelected: boolean;
  children: EncodedNodeId[];
}

export type GPUMindEvent =
  | { type: 'node-selected'; node: NodeHandle }
  | { type: 'node-deselected' }
  | { type: 'node-added'; node: NodeHandle }
  | { type: 'node-deleted'; node: NodeHandle }
  | { type: 'node-text-changed'; node: NodeHandle; text: string }
  | { type: 'canvas-panned'; dx: number; dy: number }
  | { type: 'canvas-zoomed'; scale: number }
  | { type: 'layout-changed' };
