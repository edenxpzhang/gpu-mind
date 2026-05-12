/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/**
 * Public entry for `@gpu-mind/core`.
 *
 * The high-level `GPUMind` class hides the worker / wasm / WebGPU plumbing
 * behind a small ergonomic API.
 */
export { GPUMind } from './main/GPUMind';
export type { GPUMindOptions, NodeHandle } from './main/types';
export type {
  MainToWorkerMessage,
  WorkerToMainMessage,
  EngineCommand,
  EngineEvent,
} from './protocol';
