/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/**
 * Pure-TS fallback engine that mirrors the surface of the Rust/WASM core.
 *
 * Used in two situations:
 *  1. Local development before the Rust toolchain is installed and the
 *     `pnpm build:wasm` step has produced `packages/core/wasm/*`.
 *  2. CI smoke tests where running `wasm-pack` is not desirable.
 *
 * The instance byte layouts MUST match the Rust structs in
 * `renderer::instance`.
 *
 * NodeInstance (56 bytes total):
 *   pos:           vec2<f32>   ( 8 bytes) @0
 *   size:          vec2<f32>   ( 8 bytes) @8
 *   corner_radius: f32         ( 4 bytes) @16
 *   selected:      f32         ( 4 bytes) @20
 *   color:         vec4<f32>   (16 bytes) @24 (fill color)
 *   border_color:  vec4<f32>   (16 bytes) @40 (border color)
 *
 * ConnectionInstance (48 bytes total):
 *   start:         vec2<f32>   ( 8 bytes) @0
 *   to:            vec2<f32>   ( 8 bytes) @8
 *   control:       vec2<f32>   ( 8 bytes) @16
 *   thickness:     f32         ( 4 bytes) @24
 *   color:         vec4<f32>   (16 bytes) @28
 *   _pad:          f32         ( 4 bytes) @44
 */

import type { WasmEngine } from './wasm-loader';

const NODE_INSTANCE_FLOATS = 14; // 56 bytes / 4
const CONNECTION_INSTANCE_FLOATS = 12; // 48 bytes / 4
const NODE_WIDTH = 160;
const NODE_HEIGHT = 44;
const CORNER_RADIUS = 8;
const HORIZONTAL_GAP = 80;
const VERTICAL_GAP = 16;
const CONNECTION_THICKNESS = 1.5;
// Soft blue-grey that matches the Rust renderer defaults.
const CONNECTION_COLOR: readonly [number, number, number, number] = [0.4, 0.6, 0.8, 1.0];

interface StubNode {
  id: bigint;
  parent: bigint | null;
  text: string;
  children: bigint[];
  // Layout output (centre coordinates, in canvas pixels).
  cx: number;
  cy: number;
  // Sub-tree height in pixels, used by the layout algorithm.
  subtreeHeight: number;
}

export class StubEngine implements WasmEngine {
  private readonly nodes = new Map<bigint, StubNode>();
  private readonly root: bigint;
  private nextId = 1n;
  private nodeBytes = new Uint8Array(0);
  private nodeInstances = 0;
  private connectionBytes = new Uint8Array(0);
  private connectionInstances = 0;
  private dirtyLayout = true;

  constructor(rootText: string) {
    this.root = this.allocate(rootText, null);
  }

  rootId(): bigint {
    return this.root;
  }

  nodeCount(): number {
    return this.nodes.size;
  }

  addChild(parent: bigint, text: string): bigint {
    const parentNode = this.nodes.get(parent);
    if (!parentNode) throw new Error(`Unknown parent id: ${parent}`);
    const id = this.allocate(text, parent);
    parentNode.children.push(id);
    this.dirtyLayout = true;
    return id;
  }

  layout(): Float32Array {
    this.runLayout();
    const out = new Float32Array(this.nodes.size * 4);
    let i = 0;
    for (const node of this.nodes.values()) {
      out[i * 4 + 0] = node.cx;
      out[i * 4 + 1] = node.cy;
      out[i * 4 + 2] = NODE_WIDTH;
      out[i * 4 + 3] = NODE_HEIGHT;
      i++;
    }
    return out;
  }

  hitTest(x: number, y: number): bigint {
    this.runLayout();
    // Naive linear scan; fine for the stub (the real engine uses a BVH).
    for (const node of this.nodes.values()) {
      const halfW = NODE_WIDTH / 2;
      const halfH = NODE_HEIGHT / 2;
      if (
        x >= node.cx - halfW &&
        x <= node.cx + halfW &&
        y >= node.cy - halfH &&
        y <= node.cy + halfH
      ) {
        return node.id;
      }
    }
    return 0n;
  }

  rebuildInstances(): void {
    this.runLayout();
    this.rebuildNodeInstances();
    this.rebuildConnectionInstances();
  }

  nodeInstancesBytes(): Uint8Array {
    return this.nodeBytes;
  }

  connectionInstancesBytes(): Uint8Array {
    return this.connectionBytes;
  }

  nodeInstanceCount(): number {
    return this.nodeInstances;
  }

  connectionInstanceCount(): number {
    return this.connectionInstances;
  }

  selectNode(id: bigint): void {
    // Stub implementation - no-op
  }

  deselectNode(): void {
    // Stub implementation - no-op
  }

  clearSelection(): void {
    // Stub implementation - no-op
  }

  // ---------------------------------------------------------------- private

  private rebuildNodeInstances(): void {
    const count = this.nodes.size;
    const buf = new Float32Array(count * NODE_INSTANCE_FLOATS);
    let i = 0;
    for (const node of this.nodes.values()) {
      const off = i * NODE_INSTANCE_FLOATS;
      // pos (top-left, matching the Rust convention used by the shader)
      buf[off + 0] = node.cx - NODE_WIDTH / 2;
      buf[off + 1] = node.cy - NODE_HEIGHT / 2;
      // size
      buf[off + 2] = NODE_WIDTH;
      buf[off + 3] = NODE_HEIGHT;
      // corner radius
      buf[off + 4] = CORNER_RADIUS;
      // selected (0.0 = not selected)
      buf[off + 5] = 0.0;
      // color (fill color) - root gets an accent, others a neutral fill
      if (node.id === this.root) {
        buf[off + 6] = 0.32;
        buf[off + 7] = 0.55;
        buf[off + 8] = 0.96;
        buf[off + 9] = 1.0;
      } else {
        buf[off + 6] = 1.0;
        buf[off + 7] = 1.0;
        buf[off + 8] = 1.0;
        buf[off + 9] = 1.0;
      }
      // border_color (black border for all nodes in stub engine)
      buf[off + 10] = 0.0;
      buf[off + 11] = 0.0;
      buf[off + 12] = 0.0;
      buf[off + 13] = 1.0;
      i++;
    }
    this.nodeBytes = new Uint8Array(buf.buffer);
    this.nodeInstances = count;
  }

  private rebuildConnectionInstances(): void {
    // One edge per non-root node. Iterate children lists to avoid map lookups.
    let count = 0;
    for (const node of this.nodes.values()) {
      if (node.parent !== null) count++;
    }

    const buf = new Float32Array(count * CONNECTION_INSTANCE_FLOATS);
    let i = 0;
    for (const node of this.nodes.values()) {
      if (node.parent === null) continue;
      const parent = this.nodes.get(node.parent);
      if (!parent) continue;
      const off = i * CONNECTION_INSTANCE_FLOATS;
      // from: parent centre
      buf[off + 0] = parent.cx;
      buf[off + 1] = parent.cy;
      // to: child centre
      buf[off + 2] = node.cx;
      buf[off + 3] = node.cy;
      // control: midpoint (reserved for future Bezier; currently unused)
      buf[off + 4] = (parent.cx + node.cx) * 0.5;
      buf[off + 5] = (parent.cy + node.cy) * 0.5;
      // thickness
      buf[off + 6] = CONNECTION_THICKNESS;
      // color
      buf[off + 7] = CONNECTION_COLOR[0];
      buf[off + 8] = CONNECTION_COLOR[1];
      buf[off + 9] = CONNECTION_COLOR[2];
      buf[off + 10] = CONNECTION_COLOR[3];
      // padding
      buf[off + 11] = 0;
      i++;
    }
    this.connectionBytes = new Uint8Array(buf.buffer);
    this.connectionInstances = count;
  }

  private allocate(text: string, parent: bigint | null): bigint {
    const id = this.nextId++;
    this.nodes.set(id, {
      id,
      parent,
      text,
      children: [],
      cx: 0,
      cy: 0,
      subtreeHeight: NODE_HEIGHT,
    });
    this.dirtyLayout = true;
    return id;
  }

  /**
   * Right-spreading tree layout (classic mind map).
   * Each subtree's vertical extent is computed bottom-up, then nodes are
   * placed top-down so that every parent sits at the vertical centre of its
   * children.
   */
  private runLayout(): void {
    if (!this.dirtyLayout) return;
    this.measure(this.root);
    this.place(this.root, 0, 0);
    this.dirtyLayout = false;
  }

  private measure(id: bigint): number {
    const node = this.nodes.get(id);
    if (!node) return 0;
    if (node.children.length === 0) {
      node.subtreeHeight = NODE_HEIGHT;
      return node.subtreeHeight;
    }
    let total = 0;
    for (let i = 0; i < node.children.length; i++) {
      if (i > 0) total += VERTICAL_GAP;
      const childId = node.children[i];
      if (childId !== undefined) {
        total += this.measure(childId);
      }
    }
    node.subtreeHeight = Math.max(NODE_HEIGHT, total);
    return node.subtreeHeight;
  }

  private place(id: bigint, x: number, centerY: number): void {
    const node = this.nodes.get(id);
    if (!node) return;
    node.cx = x;
    node.cy = centerY;
    if (node.children.length === 0) return;
    const childX = x + NODE_WIDTH + HORIZONTAL_GAP;
    let cursor = centerY - node.subtreeHeight / 2;
    for (const childId of node.children) {
      const child = this.nodes.get(childId);
      if (!child) continue;
      const cy = cursor + child.subtreeHeight / 2;
      this.place(childId, childX, cy);
      cursor += child.subtreeHeight + VERTICAL_GAP;
    }
  }
}
