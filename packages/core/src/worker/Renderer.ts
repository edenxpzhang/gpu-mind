/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 * @updated-by AI: edenxpzhang
 * @updated-date 2026-05-12
 * Remove grid pipeline/shader/bind group – grid drawing eliminated.
 */
/// <reference types="@webgpu/types" />

import { NODE_SHADER } from './shaders/node.wgsl';
import { CONNECTION_SHADER } from './shaders/connection.wgsl';

/**
 * Minimal WebGPU renderer.
 *
 * v0 responsibilities:
 *  - Own the device, context, and two render pipelines:
 *      1. Connections pipeline -- instanced quad-per-edge, SDF-AA line.
 *      2. Nodes pipeline       -- instanced quad-per-node, SDF rounded rect.
 *  - Accept tightly-packed instance buffers from the WASM engine and upload
 *    them once per frame.
 *
 * MSDF text will land in M4.
 */
export class Renderer {
  private readonly device: GPUDevice;
  private readonly context: GPUCanvasContext;
  private readonly format: GPUTextureFormat;
  private readonly nodePipeline: GPURenderPipeline;
  private readonly connectionPipeline: GPURenderPipeline;
  private readonly viewportBuffer: GPUBuffer;
  private readonly nodeBindGroup: GPUBindGroup;
  private readonly connectionBindGroup: GPUBindGroup;
  private nodeInstanceBuffer: GPUBuffer | null = null;
  private nodeInstanceCapacity = 0;
  private connectionInstanceBuffer: GPUBuffer | null = null;
  private connectionInstanceCapacity = 0;
  private width: number;
  private height: number;
  private panX = 0;
  private panY = 0;
  private scale = 1.0;

  private constructor(
    device: GPUDevice,
    context: GPUCanvasContext,
    format: GPUTextureFormat,
    nodePipeline: GPURenderPipeline,
    connectionPipeline: GPURenderPipeline,
    viewportBuffer: GPUBuffer,
    nodeBindGroup: GPUBindGroup,
    connectionBindGroup: GPUBindGroup,
    width: number,
    height: number,
  ) {
    this.device = device;
    this.context = context;
    this.format = format;
    this.nodePipeline = nodePipeline;
    this.connectionPipeline = connectionPipeline;
    this.viewportBuffer = viewportBuffer;
    this.nodeBindGroup = nodeBindGroup;
    this.connectionBindGroup = connectionBindGroup;
    this.width = width;
    this.height = height;
  }

  static async create(canvas: OffscreenCanvas): Promise<Renderer> {
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) throw new Error('No GPU adapter available.');
    const device = await adapter.requestDevice();

    const context = canvas.getContext('webgpu') as GPUCanvasContext | null;
    if (!context) throw new Error('Failed to get WebGPU context from OffscreenCanvas.');

    const format = navigator.gpu.getPreferredCanvasFormat();
    context.configure({ device, format, alphaMode: 'premultiplied' });

    // --- Node pipeline ---------------------------------------------------
    const nodeShader = device.createShaderModule({ code: NODE_SHADER });

    // === AI Generated Code Start edenxpzhang===
    // NodeInstance layout - must mirror Rust `renderer::instance::NodeInstance`:
    //   pos: vec2<f32>          (8 bytes) @0
    //   size: vec2<f32>         (8 bytes) @8
    //   corner_radius: f32      (4 bytes) @16
    //   selected: f32           (4 bytes) @20
    //   color: vec4<f32>        (16 bytes) @24 (fill color)
    //   border_color: vec4<f32>  (16 bytes) @40 (border color)
    // Total = 56 bytes.
    const nodeInstanceStride = 56;
    // === AI Generated Code End edenxpzhang===

    const nodePipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: nodeShader,
        entryPoint: 'vs_main',
        buffers: [
          {
            arrayStride: nodeInstanceStride,
            stepMode: 'instance',
            attributes: [
              { shaderLocation: 0, offset: 0, format: 'float32x2' }, // pos
              { shaderLocation: 1, offset: 8, format: 'float32x2' }, // size
              { shaderLocation: 2, offset: 16, format: 'float32' }, // corner radius
              { shaderLocation: 3, offset: 20, format: 'float32' }, // selected
              { shaderLocation: 4, offset: 24, format: 'float32x4' }, // color (fill)
              { shaderLocation: 5, offset: 40, format: 'float32x4' }, // border_color
            ],
          },
        ],
      },
      fragment: {
        module: nodeShader,
        entryPoint: 'fs_main',
        targets: [{ format }],
      },
      primitive: { topology: 'triangle-strip', stripIndexFormat: 'uint32' },
    });

    // --- Connection pipeline --------------------------------------------
    const connectionShader = device.createShaderModule({ code: CONNECTION_SHADER });

    // === AI Generated Code Start edenxpzhang===
    // ConnectionInstance layout - must mirror Rust
    // `renderer::instance::ConnectionInstance`:
    //   start:     vec2<f32> ( 8B) @0
    //   to:        vec2<f32> ( 8B) @8
    //   control:   vec2<f32> ( 8B) @16
    //   thickness: f32       ( 4B) @24
    //   color:     vec4<f32> (16B) @28
    //   _pad:      f32       ( 4B) @44
    // Total = 48 bytes.
    const connectionInstanceStride = 48;
    // === AI Generated Code End edenxpzhang===

    const connectionPipeline = device.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: connectionShader,
        entryPoint: 'vs_main',
        buffers: [
          {
            arrayStride: connectionInstanceStride,
            stepMode: 'instance',
            attributes: [
              { shaderLocation: 0, offset: 0, format: 'float32x2' }, // start
              { shaderLocation: 1, offset: 8, format: 'float32x2' }, // to
              { shaderLocation: 2, offset: 16, format: 'float32x2' }, // control
              { shaderLocation: 3, offset: 24, format: 'float32' }, // thickness
              { shaderLocation: 4, offset: 28, format: 'float32x4' }, // color
            ],
          },
        ],
      },
      fragment: {
        module: connectionShader,
        entryPoint: 'fs_main',
        targets: [{ format }],
      },
      primitive: { topology: 'triangle-strip', stripIndexFormat: 'uint32' },
    });

    // --- Shared viewport uniform ----------------------------------------
    // Viewport: 8 x f32 = 32 bytes
    //   width, height, panX, panY, scale, _pad1, _pad2, _pad3
    const viewportBuffer = device.createBuffer({
      size: 32,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    const nodeBindGroup = device.createBindGroup({
      layout: nodePipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: viewportBuffer } }],
    });
    const connectionBindGroup = device.createBindGroup({
      layout: connectionPipeline.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: { buffer: viewportBuffer } }],
    });

    const r = new Renderer(
      device,
      context,
      format,
      nodePipeline,
      connectionPipeline,
      viewportBuffer,
      nodeBindGroup,
      connectionBindGroup,
      canvas.width,
      canvas.height,
    );
    r.uploadUniforms();
    return r;
  }

  resize(width: number, height: number): void {
    this.width = width;
    this.height = height;
    this.uploadUniforms();
  }

  draw(
    nodeBytes: Uint8Array,
    nodeCount: number,
    connBytes: Uint8Array,
    connCount: number,
  ): void {
    if (nodeCount > 0) this.ensureNodeBuffer(nodeBytes.byteLength);
    if (this.nodeInstanceBuffer && nodeCount > 0) {
      this.device.queue.writeBuffer(this.nodeInstanceBuffer, 0, nodeBytes.buffer);
    }

    if (connCount > 0) this.ensureConnectionBuffer(connBytes.byteLength);
    if (this.connectionInstanceBuffer && connCount > 0) {
      this.device.queue.writeBuffer(
        this.connectionInstanceBuffer,
        0,
        connBytes.buffer,
      );
    }

    const encoder = this.device.createCommandEncoder();
    const pass = encoder.beginRenderPass({
      colorAttachments: [
        {
          view: this.context.getCurrentTexture().createView(),
          loadOp: 'clear',
          clearValue: { r: 1.0, g: 1.0, b: 1.0, a: 1.0 }, // white background
          storeOp: 'store',
        },
      ],
    });

    // Connections must render *before* nodes so the rounded rectangles sit
    // on top of the incoming/outgoing line stubs.
    if (connCount > 0 && this.connectionInstanceBuffer) {
      pass.setPipeline(this.connectionPipeline);
      pass.setBindGroup(0, this.connectionBindGroup);
      pass.setVertexBuffer(0, this.connectionInstanceBuffer);
      pass.draw(4, connCount, 0, 0);
    }

    if (nodeCount > 0 && this.nodeInstanceBuffer) {
      pass.setPipeline(this.nodePipeline);
      pass.setBindGroup(0, this.nodeBindGroup);
      pass.setVertexBuffer(0, this.nodeInstanceBuffer);
      // 4-vertex triangle-strip quad, expanded in the vertex shader.
      pass.draw(4, nodeCount, 0, 0);
    }
    pass.end();
    this.device.queue.submit([encoder.finish()]);
  }

  destroy(): void {
    this.nodeInstanceBuffer?.destroy();
    this.connectionInstanceBuffer?.destroy();
    this.viewportBuffer.destroy();
    this.device.destroy();
  }

  private ensureNodeBuffer(byteLength: number): void {
    if (byteLength <= this.nodeInstanceCapacity && this.nodeInstanceBuffer) return;
    this.nodeInstanceBuffer?.destroy();
    // Round up to next 4 KiB to amortise reallocation.
    const cap = Math.max(4096, Math.ceil(byteLength / 4096) * 4096);
    this.nodeInstanceBuffer = this.device.createBuffer({
      size: cap,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this.nodeInstanceCapacity = cap;
  }

  private ensureConnectionBuffer(byteLength: number): void {
    if (
      byteLength <= this.connectionInstanceCapacity &&
      this.connectionInstanceBuffer
    ) {
      return;
    }
    this.connectionInstanceBuffer?.destroy();
    const cap = Math.max(4096, Math.ceil(byteLength / 4096) * 4096);
    this.connectionInstanceBuffer = this.device.createBuffer({
      size: cap,
      usage: GPUBufferUsage.VERTEX | GPUBufferUsage.COPY_DST,
    });
    this.connectionInstanceCapacity = cap;
  }

  private uploadUniforms(): void {
    // Upload viewport data: [width, height, panX, panY, scale, _pad1, _pad2, _pad3]
    const viewportData = new Float32Array([
      this.width, this.height, this.panX, this.panY, this.scale, 0, 0, 0,
    ]);
    this.device.queue.writeBuffer(this.viewportBuffer, 0, viewportData);
  }

  /** Update only the viewport transform (pan/zoom) without recreating buffers. */
  updateViewport(panX: number, panY: number, scale: number): void {
    this.panX = panX;
    this.panY = panY;
    this.scale = scale;
    const data = new Float32Array([
      this.width, this.height, panX, panY, scale, 0, 0, 0,
    ]);
    this.device.queue.writeBuffer(this.viewportBuffer, 0, data);
  }
}
