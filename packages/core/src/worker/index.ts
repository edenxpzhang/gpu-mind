/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/// <reference lib="WebWorker" />

import type {
  EngineCommand,
  EngineEvent,
  MainToWorkerMessage,
  WorkerToMainMessage,
} from '../protocol';
import { Renderer } from './Renderer';
import { loadEngine, type WasmEngine } from './wasm-loader';

declare const self: DedicatedWorkerGlobalScope;

let engine: WasmEngine | null = null;
let renderer: Renderer | null = null;
let frameCount = 0;
let selectedNodeId: bigint | null = null;

// --- Viewport state (pan / zoom) ---------------------------
let vpPanX = 0;
let vpPanY = 0;
let vpScale = 1.0;

self.addEventListener('message', async (ev: MessageEvent<MainToWorkerMessage>) => {
  const { seq, cmd } = ev.data;
  try {
    const evt = await dispatch(cmd);
    reply(seq, evt);
  } catch (e) {
    reply(seq, { type: 'error', message: (e as Error).message });
  }
});

async function dispatch(cmd: EngineCommand): Promise<EngineEvent> {
  switch (cmd.type) {
    case 'init': {
      engine = await loadEngine(cmd.rootText);
      renderer = await Renderer.create(cmd.canvas);
      return { type: 'ready', rootId: engine.rootId() };
    }
    case 'add-child': {
      assert(engine);
      const id = engine.addChild(cmd.parent, cmd.text);
      return { type: 'child-added', id };
    }
    case 'build-tree': {
      assert(engine);
      const count = engine.buildTreeFromJson(cmd.rootText, cmd.items);
      return { type: 'tree-built', count };
    }
    case 'layout': {
      assert(engine);
      const bbox = engine.layout();
      return {
        type: 'layout-done',
        bbox: [bbox[0]!, bbox[1]!, bbox[2]!, bbox[3]!],
      };
    }
    case 'hit-test': {
      assert(engine);
      // cmd.x / cmd.y are already in world coordinates (main thread did the transform).
      const id = engine.hitTest(cmd.x, cmd.y);
      return { type: 'hit-result', id };
    }
    case 'render': {
      assert(engine);
      assert(renderer);
      engine.rebuildInstances();
      renderer.draw(
        engine.nodeInstancesBytes(),
        engine.nodeInstanceCount(),
        engine.connectionInstancesBytes(),
        engine.connectionInstanceCount(),
      );
      return { type: 'rendered', frame: ++frameCount };
    }
    case 'resize': {
      renderer?.resize(cmd.width, cmd.height);
      return { type: 'rendered', frame: frameCount };
    }
    case 'set-text': {
      assert(engine);
      // TODO: Implement setText in WASM engine
      // engine.setText(cmd.id, cmd.text);
      return { type: 'text-updated', id: cmd.id };
    }
    case 'destroy': {
      renderer?.destroy();
      renderer = null;
      engine = null;
      selectedNodeId = null;
      vpPanX = 0;
      vpPanY = 0;
      vpScale = 1.0;
      return { type: 'rendered', frame: frameCount };
    }
    case 'select-node': {
      assert(engine);
      engine.selectNode(cmd.id);
      selectedNodeId = cmd.id;
      return { type: 'node-selected', id: cmd.id };
    }
    case 'deselect-node': {
      assert(engine);
      engine.clearSelection();
      selectedNodeId = null;
      return { type: 'node-deselected' };
    }
    case 'pan-canvas': {
      assert(renderer);
      // Set absolute values (main thread sends physical-pixel pan directly)
      vpPanX = cmd.x;
      vpPanY = cmd.y;
      renderer.updateViewport(vpPanX, vpPanY, vpScale);
      // Re-render immediately so the user sees the result.
      if (engine) {
        engine.rebuildInstances();
        renderer.draw(
          engine.nodeInstancesBytes(),
          engine.nodeInstanceCount(),
          engine.connectionInstancesBytes(),
          engine.connectionInstanceCount(),
        );
      }
      return { type: 'canvas-panned', dx: cmd.x, dy: cmd.y };
    }
    case 'zoom-canvas': {
      assert(renderer);
      const oldScale = vpScale;
      vpScale = Math.max(0.1, Math.min(5.0, cmd.scale));

      // Zoom towards the mouse cursor (cmd.centerX, cmd.centerY are screen coords).
      if (cmd.centerX !== undefined && cmd.centerY !== undefined) {
        const ratio = vpScale / oldScale;
        vpPanX = cmd.centerX - (cmd.centerX - vpPanX) * ratio;
        vpPanY = cmd.centerY - (cmd.centerY - vpPanY) * ratio;
      }

      renderer.updateViewport(vpPanX, vpPanY, vpScale);
      // Re-render immediately.
      if (engine) {
        engine.rebuildInstances();
        renderer.draw(
          engine.nodeInstancesBytes(),
          engine.nodeInstanceCount(),
          engine.connectionInstancesBytes(),
          engine.connectionInstanceCount(),
        );
      }
      return { type: 'canvas-zoomed', scale: vpScale };
    }
    case 'reset-canvas': {
      assert(renderer);
      vpPanX  = 0;
      vpPanY  = 0;
      vpScale  = 1.0;
      renderer.updateViewport(0, 0, 1.0);
      if (engine) {
        engine.rebuildInstances();
        renderer.draw(
          engine.nodeInstancesBytes(),
          engine.nodeInstanceCount(),
          engine.connectionInstancesBytes(),
          engine.connectionInstanceCount(),
        );
      }
      return { type: 'canvas-panned', dx: 0, dy: 0 };
    }
  }

  // Default return for unknown commands
  return { type: 'error', message: `Unknown command: ${(cmd as any).type}` };
}

function reply(seq: number, evt: EngineEvent): void {
  const msg: WorkerToMainMessage = { seq, evt };
  self.postMessage(msg);
}

function assert<T>(v: T | null | undefined): asserts v is T {
  if (v == null) throw new Error('[GPUMind worker] engine not initialized');
}
