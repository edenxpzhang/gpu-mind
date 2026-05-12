/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
import type {
  EncodedNodeId,
  EngineCommand,
  EngineEvent,
  MainToWorkerMessage,
  WorkerToMainMessage,
} from '../protocol';
import type { GPUMindOptions, NodeHandle, CanvasState, NodeInfo, GPUMindEvent } from './types';
import { TextEditor } from './TextEditor';
import { InteractionManager } from './InteractionManager';

/**
 * Public-facing engine handle. Wraps a worker that owns the WASM scene graph
 * and the OffscreenCanvas WebGPU context.
 */
export class GPUMind {
  private readonly worker: Worker;
  private readonly canvas: HTMLCanvasElement;
  private seq = 0;
  private rootId: EncodedNodeId = 0n;
  private readonly pending = new Map<number, (e: EngineEvent) => void>();
  private destroyed = false;
  private textEditor: TextEditor | null = null;
  private interactionManager: InteractionManager | null = null;
  private eventListeners: Map<string, ((event: GPUMindEvent) => void)[]> = new Map();

  private constructor(opts: GPUMindOptions, worker: Worker, canvas: HTMLCanvasElement) {
    this.worker = worker;
    this.canvas = canvas;
    this.worker.addEventListener('message', this.onMessage);
  }

  /**
   * Create and bootstrap an engine instance. Performs an async handshake with
   * the worker so that consumers get back a fully-initialised object.
   */
  static async create(opts: GPUMindOptions): Promise<GPUMind> {
    if (typeof navigator === 'undefined' || !('gpu' in navigator)) {
      throw new Error('[GPUMind] WebGPU is required but not available in this browser.');
    }

    const canvas = document.createElement('canvas');
    const dpr = opts.dpr ?? window.devicePixelRatio ?? 1;
    const rect = opts.container.getBoundingClientRect();
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    canvas.style.width = '100%';
    canvas.style.height = '100%';
    canvas.style.display = 'block';
    opts.container.appendChild(canvas);

    if (!('transferControlToOffscreen' in canvas)) {
      throw new Error('[GPUMind] OffscreenCanvas is required but not supported.');
    }
    const offscreen = canvas.transferControlToOffscreen();

    // Vite handles `new Worker(new URL(...), { type: 'module' })` natively.
    const worker = new Worker(new URL('../worker/index.ts', import.meta.url), {
      type: 'module',
      name: 'gpu-mind-worker',
    });

    const instance = new GPUMind(opts, worker, canvas);

    await instance.send(
      { type: 'init', canvas: offscreen, rootText: opts.rootText ?? 'Central Topic' },
      [offscreen],
    ).then((evt) => {
      if (evt.type === 'ready') {
        instance.rootId = evt.rootId;
      } else if (evt.type === 'error') {
        throw new Error(`[GPUMind] init failed: ${evt.message}`);
      }
    });

    // Initialize text editor - create a separate canvas for text editing
    const textCanvas = document.createElement('canvas');
    textCanvas.style.position = 'absolute';
    textCanvas.style.top = '0';
    textCanvas.style.left = '0';
    textCanvas.style.width = '100%';
    textCanvas.style.height = '100%';
    textCanvas.style.pointerEvents = 'none'; // Allow events to pass through to main canvas
    opts.container.appendChild(textCanvas);
    
    instance.textEditor = new TextEditor({
      canvas: textCanvas,
      mindCanvas: instance,
      fontSize: 14,
      fontFamily: 'system-ui, sans-serif',
      padding: 8,
    });

    // Initialize interaction manager
    instance.interactionManager = new InteractionManager({
      canvas: canvas,
      mindCanvas: instance,
      enablePan: opts.enablePan ?? true,
      enableZoom: opts.enableZoom ?? true,
      minScale: opts.minScale ?? 0.1,
      maxScale: opts.maxScale ?? 5.0,
      onEvent: (event) => instance.handleInteractionEvent(event),
    });

    return instance;
  }

  /** Add a child node under the given parent (defaults to root). */
  async addChild(text: string, parent?: NodeHandle): Promise<NodeHandle> {
    const evt = await this.send({
      type: 'add-child',
      parent: parent?.id ?? this.rootId,
      text,
    });
    if (evt.type !== 'child-added') {
      throw new Error('[GPUMind] addChild failed');
    }
    return { id: evt.id };
  }

  /**
   * Build the entire tree from a flat list in one batch.
   * `items` is an array of { parentIdx, text } where `parentIdx` is the
   * index of the parent in the same array (-1 or 0 means root).
   * Returns the total number of nodes created.
   */
  async buildTree(rootText: string, items: { parentIdx: number; text: string }[]): Promise<number> {
    const evt = await this.send({ type: 'build-tree', rootText, items });
    if (evt.type !== 'tree-built') {
      throw new Error('[GPUMind] buildTree failed');
    }
    return evt.count;
  }

  /** Re-run layout. */
  async layout(): Promise<[number, number, number, number]> {
    const evt = await this.send({ type: 'layout' });
    if (evt.type !== 'layout-done') {
      throw new Error('[GPUMind] layout failed');
    }
    return evt.bbox;
  }

  /** Render one frame. */
  async render(): Promise<void> {
    await this.send({ type: 'render' });
  }

  /** Hit-test a viewport-local point. Returns `null` on miss. */
  async hitTest(x: number, y: number): Promise<NodeHandle | null> {
    const evt = await this.send({ type: 'hit-test', x, y });
    if (evt.type !== 'hit-result') return null;
    return evt.id === 0n ? null : { id: evt.id };
  }

  /** Set text for a node. */
  async setText(node: NodeHandle, text: string): Promise<void> {
    const evt = await this.send({ type: 'set-text', id: node.id, text });
    if (evt.type !== 'text-updated') {
      throw new Error('[GPUMind] setText failed');
    }
  }

  /** Select a node. */
  async selectNode(node: NodeHandle): Promise<void> {
    const evt = await this.send({ type: 'select-node', id: node.id });
    if (evt.type !== 'node-selected') {
      throw new Error('[GPUMind] selectNode failed');
    }
  }

  /** Deselect current node. */
  async deselectNode(): Promise<void> {
    const evt = await this.send({ type: 'deselect-node' });
    if (evt.type !== 'node-deselected') {
      throw new Error('[GPUMind] deselectNode failed');
    }
  }

  /** Delete a node. */
  async deleteNode(node: NodeHandle): Promise<void> {
    const evt = await this.send({ type: 'delete-node', id: node.id });
    if (evt.type !== 'node-deleted') {
      throw new Error('[GPUMind] deleteNode failed');
    }
  }

  /** Pan the canvas to absolute position (physical pixels). */
  async panCanvas(x: number, y: number): Promise<void> {
    const evt = await this.send({ type: 'pan-canvas', x, y });
    if (evt.type !== 'canvas-panned') {
      throw new Error('[GPUMind] panCanvas failed');
    }
  }

  /** Zoom the canvas to specified scale. */
  async zoomCanvas(scale: number, centerX?: number, centerY?: number): Promise<void> {
    const evt = await this.send({ type: 'zoom-canvas', scale, centerX, centerY });
    if (evt.type !== 'canvas-zoomed') {
      throw new Error('[GPUMind] zoomCanvas failed');
    }
  }

  /** Get current canvas state. */
  async getCanvasState(): Promise<CanvasState> {
    // TODO: Implement state query from WASM engine
    return {
      scale: 1.0,
      offsetX: 0,
      offsetY: 0,
      selectedNodeId: null,
      width: this.canvas.width,
      height: this.canvas.height,
    };
  }

  /** Get node information. */
  async getNodeInfo(node: NodeHandle): Promise<NodeInfo> {
    // TODO: Implement node info query from WASM engine
    return {
      id: node.id,
      text: 'Node Text',
      x: 0,
      y: 0,
      width: 120,
      height: 36,
      isSelected: false,
      children: [],
    };
  }

  /** Add event listener for GPUMind events. */
  addEventListener(type: string, listener: (event: GPUMindEvent) => void): void {
    if (!this.eventListeners.has(type)) {
      this.eventListeners.set(type, []);
    }
    this.eventListeners.get(type)!.push(listener);
  }

  /** Remove event listener. */
  removeEventListener(type: string, listener: (event: GPUMindEvent) => void): void {
    const listeners = this.eventListeners.get(type);
    if (listeners) {
      const index = listeners.indexOf(listener);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    }
  }

  /** Handle interaction events from InteractionManager. */
  private handleInteractionEvent(event: GPUMindEvent): void {
    const listeners = this.eventListeners.get(event.type);
    if (listeners) {
      listeners.forEach(listener => listener(event));
    }
  }



  /** Reset canvas transform to identity. */
  async resetTransform(): Promise<void> {
    if (!this.interactionManager) {
      throw new Error('[GPUMind] InteractionManager not initialized');
    }

    // 1. Tell InteractionManager to compute deltas and send them to worker.
    //    This brings worker viewport state to (0,0,1.0).
    // 2. Then send reset-canvas as a safety net to guarantee exact state.
    await this.interactionManager.resetTransform();
    await this.send({ type: 'reset-canvas' });
    this.handleInteractionEvent({ type: 'canvas-zoomed', scale: 1.0 });
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    
    // Destroy interaction manager first
    if (this.interactionManager) {
      this.interactionManager.destroy();
      this.interactionManager = null;
    }
    
    // Destroy text editor
    if (this.textEditor) {
      this.textEditor.destroy();
      this.textEditor = null;
    }
    
    // Clear event listeners
    this.eventListeners.clear();
    
    void this.send({ type: 'destroy' }).finally(() => {
      this.worker.removeEventListener('message', this.onMessage);
      this.worker.terminate();
      this.canvas.remove();
    });
  }

  // --- internals ---------------------------------------------------------

  private send(cmd: EngineCommand, transfer: Transferable[] = []): Promise<EngineEvent> {
    if (this.destroyed) {
      return Promise.reject(new Error('[GPUMind] engine has been destroyed'));
    }
    const seq = ++this.seq;
    return new Promise<EngineEvent>((resolve) => {
      this.pending.set(seq, resolve);
      const msg: MainToWorkerMessage = { seq, cmd };
      this.worker.postMessage(msg, transfer);
    });
  }

  private onMessage = (ev: MessageEvent<WorkerToMainMessage>): void => {
    const { seq, evt } = ev.data;
    const cb = this.pending.get(seq);
    if (cb) {
      this.pending.delete(seq);
      cb(evt);
    }
  };
}
