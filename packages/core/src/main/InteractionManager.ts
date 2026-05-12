/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */

import type { GPUMind } from './GPUMind';
import type { GPUMindEvent } from './types';

export interface InteractionOptions {
  canvas: HTMLCanvasElement;
  mindCanvas: GPUMind;
  enablePan?: boolean;
  enableZoom?: boolean;
  minScale?: number;
  maxScale?: number;
  onEvent?: (event: GPUMindEvent) => void;
}

/**
 * Handles user interactions: drag to pan, wheel to zoom, click to select nodes.
 *
 * Pan/zoom state is tracked locally (for hit-testing) and also sent to the
 * worker so the GPU uniforms stay in sync.
 */
export class InteractionManager {
  private readonly canvas: HTMLCanvasElement;
  private readonly mindCanvas: GPUMind;
  private readonly enablePan: boolean;
  private readonly enableZoom: boolean;
  private readonly minScale: number;
  private readonly maxScale: number;
  private readonly onEvent?: (event: GPUMindEvent) => void;

  private isDragging = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastPanX = 0;
  private lastPanY = 0;

  // Pan/zoom state (kept in sync with the worker)
  private panX = 0;
  private panY = 0;
  private scale = 1.0;

  constructor(options: InteractionOptions) {
    this.canvas = options.canvas;
    this.mindCanvas = options.mindCanvas;
    this.enablePan = options.enablePan ?? true;
    this.enableZoom = options.enableZoom ?? true;
    this.minScale = options.minScale ?? 0.1;
    this.maxScale = options.maxScale ?? 5.0;
    this.onEvent = options.onEvent;

    this.setupEventListeners();
  }

  /** Return the device pixel ratio for the canvas (physical / CSS size). */
  private getDPR(): number {
    return this.canvas.width / Math.max(1, this.canvas.clientWidth);
  }

  private setupEventListeners(): void {
    this.canvas.addEventListener('mousedown', this.handleMouseDown.bind(this));
    this.canvas.addEventListener('mousemove', this.handleMouseMove.bind(this));
    this.canvas.addEventListener('mouseup', this.handleMouseUp.bind(this));
    this.canvas.addEventListener('mouseleave', this.handleMouseLeave.bind(this));

    this.canvas.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: false });
    this.canvas.addEventListener('touchmove', this.handleTouchMove.bind(this), { passive: false });
    this.canvas.addEventListener('touchend', this.handleTouchEnd.bind(this));

    this.canvas.addEventListener('wheel', this.handleWheel.bind(this), { passive: false });

    this.canvas.addEventListener('click', this.handleClick.bind(this));

    this.canvas.tabIndex = 0;
    this.canvas.style.outline = 'none';
  }

  private handleMouseDown = (event: MouseEvent): void => {
    if (event.button !== 0) return;

    this.isDragging = true;
    this.dragStartX = event.clientX;
    this.dragStartY = event.clientY;
    this.lastPanX = this.panX;
    this.lastPanY = this.panY;

    this.canvas.style.cursor = 'grabbing';
  };

  private handleMouseMove = (event: MouseEvent): void => {
    if (!this.isDragging || !this.enablePan) return;

    const dx = event.clientX - this.dragStartX;
    const dy = event.clientY - this.dragStartY;

    // Update local state immediately (for hit-testing) — kept in CSS pixels
    this.panX = this.lastPanX + dx;
    this.panY = this.lastPanY + dy;

    // Send absolute pan to worker (physical pixels); worker sets directly, no accumulation
    const dpr = this.getDPR();
    void this.mindCanvas.panCanvas(this.panX * dpr, this.panY * dpr);
  };

  private handleMouseUp = (): void => {
    if (!this.isDragging) return;
    this.isDragging = false;
    this.canvas.style.cursor = 'default';

    if (this.enablePan && (this.panX !== this.lastPanX || this.panY !== this.lastPanY)) {
      this.onEvent?.({ type: 'canvas-panned', dx: this.panX - this.lastPanX, dy: this.panY - this.lastPanY });
    }
  };

  private handleMouseLeave = (): void => {
    this.isDragging = false;
    this.canvas.style.cursor = 'default';
  };

  private handleTouchStart = (event: TouchEvent): void => {
    if (event.touches.length !== 1) return;

    event.preventDefault();
    this.isDragging = true;
    const touch = event.touches[0];
    this.dragStartX = touch!.clientX;
    this.dragStartY = touch!.clientY;
    this.lastPanX = this.panX;
    this.lastPanY = this.panY;
  };

  private handleTouchMove = (event: TouchEvent): void => {
    if (!this.isDragging || !this.enablePan || event.touches.length !== 1) return;

    event.preventDefault();
    const touch = event.touches[0];
    const dx = touch!.clientX - this.dragStartX;
    const dy = touch!.clientY - this.dragStartY;

    this.panX = this.lastPanX + dx;
    this.panY = this.lastPanY + dy;

    const dpr = this.getDPR();
    void this.mindCanvas.panCanvas(this.panX * dpr, this.panY * dpr);
  };

  private handleTouchEnd = (): void => {
    this.isDragging = false;
  };

  private handleWheel = (event: WheelEvent): void => {
    if (!this.enableZoom) return;

    event.preventDefault();

    const rect = this.canvas.getBoundingClientRect();
    const mouseX = event.clientX - rect.left;
    const mouseY = event.clientY - rect.top;

    const zoomFactor = event.deltaY > 0 ? 0.95 : 1.05;
    const newScale = Math.max(this.minScale, Math.min(this.maxScale, this.scale * zoomFactor));

    if (newScale !== this.scale) {
      this.zoomTo(newScale, mouseX, mouseY);
    }
  };

  private handleClick = async (event: MouseEvent): Promise<void> => {
    // Skip click if we just finished a drag
    if (this.isDragging) return;

    const rect = this.canvas.getBoundingClientRect();
    const x = event.clientX - rect.left;
    const y = event.clientY - rect.top;

    // Convert to world coordinates using local pan/zoom state
    const worldX = (x - this.panX) / this.scale;
    const worldY = (y - this.panY) / this.scale;

    const node = await this.mindCanvas.hitTest(worldX, worldY);
    if (node) {
      await this.mindCanvas.selectNode(node);
      this.onEvent?.({ type: 'node-selected', node });
    } else {
      await this.mindCanvas.deselectNode();
      this.onEvent?.({ type: 'node-deselected' });
    }
  };

  private zoomTo(scale: number, centerX?: number, centerY?: number): void {
    const dpr = this.getDPR();

    // Update local state (kept in CSS pixels for hit-test)
    if (centerX !== undefined && centerY !== undefined) {
      const zoomRatio = scale / this.scale;
      this.panX = centerX - (centerX - this.panX) * zoomRatio;
      this.panY = centerY - (centerY - this.panY) * zoomRatio;
    }
    this.scale = scale;

    // Send to worker in physical pixels
    void this.mindCanvas.zoomCanvas(
      scale,
      centerX != null ? centerX * dpr : undefined,
      centerY != null ? centerY * dpr : undefined,
    );
  }

  /** Reset canvas transform to identity. */
  resetTransform(): void {
    const dpr = this.getDPR();
    // 1. Tell worker the absolute pan (0,0) in physical pixels
    void this.mindCanvas.panCanvas(0, 0);
    // 2. Reset zoom in worker
    if (this.scale !== 1.0) {
      void this.mindCanvas.zoomCanvas(1.0);
    }
    this.panX = 0;
    this.panY = 0;
    this.scale = 1.0;
  }

  /** Get current transform state. */
  getTransform(): { panX: number; panY: number; scale: number } {
    return { panX: this.panX, panY: this.panY, scale: this.scale };
  }

  /** Set transform state (CSS pixel values). Sends absolute pan*DPR to worker. */
  setTransform(panX: number, panY: number, scale: number): void {
    const clampedScale = Math.max(this.minScale, Math.min(this.maxScale, scale));
    const dpr = this.getDPR();
    this.panX = panX;
    this.panY = panY;
    this.scale = clampedScale;
    void this.mindCanvas.panCanvas(panX * dpr, panY * dpr);
    void this.mindCanvas.zoomCanvas(clampedScale);
  }

  destroy(): void {
    this.canvas.removeEventListener('mousedown', this.handleMouseDown);
    this.canvas.removeEventListener('mousemove', this.handleMouseMove);
    this.canvas.removeEventListener('mouseup', this.handleMouseUp);
    this.canvas.removeEventListener('mouseleave', this.handleMouseLeave);
    this.canvas.removeEventListener('touchstart', this.handleTouchStart);
    this.canvas.removeEventListener('touchmove', this.handleTouchMove);
    this.canvas.removeEventListener('touchend', this.handleTouchEnd);
    this.canvas.removeEventListener('wheel', this.handleWheel);
    this.canvas.removeEventListener('click', this.handleClick);
  }
}
