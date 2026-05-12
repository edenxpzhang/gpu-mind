/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */

import type { GPUMind } from './GPUMind';

export interface TextEditorOptions {
  canvas: HTMLCanvasElement;
  mindCanvas: GPUMind;
  fontSize?: number;
  fontFamily?: string;
  padding?: number;
}

/**
 * High-performance text editor using Canvas 2D API.
 * Renders directly on top of WebGPU canvas for seamless integration.
 */
export class TextEditor {
  private readonly canvas: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly mindCanvas: GPUMind;
  private readonly fontSize: number;
  private readonly fontFamily: string;
  private readonly padding: number;
  
  private isEditing = false;
  private currentNodeId: bigint | null = null;
  private currentText = '';
  private cursorPosition = 0;
  private cursorVisible = true;
  private cursorInterval: number | null = null;
  private nodeRect: DOMRect | null = null;

  constructor(options: TextEditorOptions) {
    this.canvas = options.canvas;
    this.mindCanvas = options.mindCanvas;
    this.fontSize = options.fontSize ?? 14;
    this.fontFamily = options.fontFamily ?? 'system-ui, sans-serif';
    this.padding = options.padding ?? 8;
    
    const ctx = this.canvas.getContext('2d');
    if (!ctx) throw new Error('Failed to get 2D context');
    this.ctx = ctx;
    
    this.setupEventListeners();
  }

  /** Start editing a node */
  async startEditing(nodeId: bigint, initialText: string, rect: DOMRect): Promise<void> {
    if (this.isEditing) await this.stopEditing();
    
    this.isEditing = true;
    this.currentNodeId = nodeId;
    this.currentText = initialText;
    this.cursorPosition = initialText.length;
    this.nodeRect = rect;
    
    // Start cursor blinking
    this.startCursorBlink();
    
    // Focus the canvas for keyboard input
    this.canvas.focus();
    
    this.renderEditor();
  }

  /** Stop editing and save changes */
  async stopEditing(): Promise<void> {
    if (!this.isEditing || !this.currentNodeId) return;
    
    this.stopCursorBlink();
    this.clearEditor();
    
    // Save changes to the node
    if (this.currentNodeId) {
      await this.mindCanvas.setText({ id: this.currentNodeId }, this.currentText);
    }
    
    this.isEditing = false;
    this.currentNodeId = null;
    this.currentText = '';
    this.nodeRect = null;
  }

  /** Cancel editing without saving */
  cancelEditing(): void {
    this.stopCursorBlink();
    this.clearEditor();
    this.isEditing = false;
    this.currentNodeId = null;
    this.currentText = '';
    this.nodeRect = null;
  }

  private setupEventListeners(): void {
    this.canvas.addEventListener('dblclick', this.handleDoubleClick.bind(this));
    this.canvas.addEventListener('keydown', this.handleKeyDown.bind(this));
    this.canvas.addEventListener('blur', this.handleBlur.bind(this));
    
    // Make canvas focusable for keyboard input
    this.canvas.tabIndex = 0;
    this.canvas.style.outline = 'none';
  }

  private handleDoubleClick = async (event: MouseEvent): Promise<void> => {
    if (this.isEditing) return;
    
    const canvasRect = this.canvas.getBoundingClientRect();
    const x = event.clientX - canvasRect.left;
    const y = event.clientY - canvasRect.top;
    
    const node = await this.mindCanvas.hitTest(x, y);
    if (!node) return;
    
    // Get node bounds (simplified - in real implementation, this would come from WASM)
    const nodeRect = new DOMRect(x - 60, y - 18, 120, 36);
    
    // Get current node text (simplified - in real implementation, this would come from WASM)
    const initialText = 'Node Text'; // This should be fetched from the node
    
    await this.startEditing(node.id, initialText, nodeRect);
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.isEditing) return;
    
    event.preventDefault();
    
    switch (event.key) {
      case 'Enter':
        this.stopEditing();
        break;
      case 'Escape':
        this.cancelEditing();
        break;
      case 'Backspace':
        if (this.cursorPosition > 0) {
          this.currentText = 
            this.currentText.slice(0, this.cursorPosition - 1) + 
            this.currentText.slice(this.cursorPosition);
          this.cursorPosition--;
          this.renderEditor();
        }
        break;
      case 'Delete':
        if (this.cursorPosition < this.currentText.length) {
          this.currentText = 
            this.currentText.slice(0, this.cursorPosition) + 
            this.currentText.slice(this.cursorPosition + 1);
          this.renderEditor();
        }
        break;
      case 'ArrowLeft':
        if (this.cursorPosition > 0) {
          this.cursorPosition--;
          this.renderEditor();
        }
        break;
      case 'ArrowRight':
        if (this.cursorPosition < this.currentText.length) {
          this.cursorPosition++;
          this.renderEditor();
        }
        break;
      case 'Home':
        this.cursorPosition = 0;
        this.renderEditor();
        break;
      case 'End':
        this.cursorPosition = this.currentText.length;
        this.renderEditor();
        break;
      default:
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
          this.currentText = 
            this.currentText.slice(0, this.cursorPosition) + 
            event.key + 
            this.currentText.slice(this.cursorPosition);
          this.cursorPosition++;
          this.renderEditor();
        }
        break;
    }
  }

  private handleBlur = (): void => {
    if (this.isEditing) {
      this.stopEditing();
    }
  }

  private renderEditor(): void {
    if (!this.nodeRect) return;
    
    this.clearEditor();
    
    const { x, y, width, height } = this.nodeRect;
    
    // Draw background
    this.ctx.fillStyle = 'white';
    this.ctx.strokeStyle = '#007acc';
    this.ctx.lineWidth = 2;
    this.ctx.fillRect(x, y, width, height);
    this.ctx.strokeRect(x, y, width, height);
    
    // Draw text
    this.ctx.font = `${this.fontSize}px ${this.fontFamily}`;
    this.ctx.fillStyle = 'black';
    this.ctx.textBaseline = 'middle';
    
    const textX = x + this.padding;
    const textY = y + height / 2;
    
    this.ctx.fillText(this.currentText, textX, textY);
    
    // Draw cursor
    if (this.cursorVisible) {
      const textWidth = this.ctx.measureText(this.currentText.slice(0, this.cursorPosition)).width;
      const cursorX = textX + textWidth;
      
      this.ctx.strokeStyle = 'black';
      this.ctx.lineWidth = 1;
      this.ctx.beginPath();
      this.ctx.moveTo(cursorX, textY - this.fontSize / 2);
      this.ctx.lineTo(cursorX, textY + this.fontSize / 2);
      this.ctx.stroke();
    }
  }

  private clearEditor(): void {
    if (!this.nodeRect) return;
    
    const { x, y, width, height } = this.nodeRect;
    this.ctx.clearRect(x - 1, y - 1, width + 2, height + 2);
  }

  private startCursorBlink(): void {
    this.cursorInterval = window.setInterval(() => {
      this.cursorVisible = !this.cursorVisible;
      this.renderEditor();
    }, 500);
  }

  private stopCursorBlink(): void {
    if (this.cursorInterval) {
      clearInterval(this.cursorInterval);
      this.cursorInterval = null;
    }
  }

  destroy(): void {
    this.stopCursorBlink();
    this.canvas.removeEventListener('dblclick', this.handleDoubleClick);
    this.canvas.removeEventListener('keydown', this.handleKeyDown);
    this.canvas.removeEventListener('blur', this.handleBlur);
  }
}