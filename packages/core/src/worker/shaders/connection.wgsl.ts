/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/**
 * WGSL shader for instanced parent->child connection lines.
 *
 * Geometry strategy
 * -----------------
 * Each connection is a single instance expanded to a 4-vertex triangle-strip
 * (unit quad in [0,1]^2). The vertex shader orients the quad along the
 * (from -> to) vector and inflates it to `thickness + 2 * feather` pixels so
 * the fragment shader can do 1-pixel analytic anti-aliasing based on the
 * perpendicular distance to the segment.
 *
 * Rust-side `ConnectionInstance` layout we mirror (48 bytes stride):
 *   start:     vec2<f32>  ( 8 bytes)  @offset 0
 *   to:        vec2<f32>  ( 8 bytes)  @offset 8
 *   control:   vec2<f32>  ( 8 bytes)  @offset 16   // reserved for future Bezier
 *   thickness: f32        ( 4 bytes)  @offset 24
 *   color:     vec4<f32>  (16 bytes)  @offset 28
 *   _pad:      f32        ( 4 bytes)  @offset 44
 *
 * The `control` attribute is consumed by WGSL for forward compatibility but
 * currently unused -- we rasterise straight segments. A later milestone will
 * swap this out for a quadratic-Bezier SDF without touching the CPU side.
 */

export const CONNECTION_SHADER = /* wgsl */ `
struct Viewport {
  width:  f32,
  height: f32,
  panX:   f32,
  panY:   f32,
  scale:  f32,
  _pad1:  f32,
  _pad2:  f32,
  _pad3:  f32,
};

@group(0) @binding(0) var<uniform> viewport: Viewport;

struct Instance {
  @location(0) start:      vec2<f32>,
  @location(1) to:         vec2<f32>,
  @location(2) control:    vec2<f32>,
  @location(3) thickness:  f32,
  @location(4) color:      vec4<f32>,
};

struct VsOut {
  @builtin(position) clip:          vec4<f32>,
  @location(0)        local:        vec2<f32>,  // x along segment, y perpendicular (pixels)
  @location(1)        half_thickness: f32,
  @location(2)        color:         vec4<f32>,
};

@vertex
fn vs_main(inst: Instance, @builtin(vertex_index) vid: u32) -> VsOut {
  // 4-vertex unit quad in [0,1]^2.
  let q = vec2<f32>(f32((vid >> 0u) & 1u), f32((vid >> 1u) & 1u));

  // Segment basis.
  let delta    = inst.to - inst.start;
  let seg_len  = max(length(delta), 1e-4);
  let tangent  = delta / seg_len;
  let normal   = vec2<f32>(-tangent.y, tangent.x);

  // Inflate half a pixel on each side for analytic AA.
  let feather     = 1.0;
  let half_t      = max(inst.thickness * 0.5, 0.5) + feather;

  // Position within the segment's local frame:
  //   x in [0, seg_len]   (length)
  //   y in [-half_t, +half_t] (thickness)
  let local = vec2<f32>(q.x * seg_len, (q.y - 0.5) * 2.0 * half_t);
  let world = inst.start + tangent * local.x + normal * local.y;

  // Apply pan & zoom: screen = world * scale + pan
  let screen_x = world.x * viewport.scale + viewport.panX;
  let screen_y = world.y * viewport.scale + viewport.panY;

  // Pixel -> NDC (top-left origin).
  let ndc = vec2<f32>(
    screen_x / viewport.width  * 2.0 - 1.0,
    1.0      - screen_y / viewport.height * 2.0,
  );

  var out: VsOut;
  out.clip           = vec4<f32>(ndc, 0.0, 1.0);
  out.local          = local;
  out.half_thickness = max(inst.thickness * 0.5, 0.5);
  out.color          = inst.color;
  return out;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  // Perpendicular distance from the segment's centre-line.
  let d    = abs(in.local.y) - in.half_thickness;
  let aa   = fwidth(d);
  let alpha = 1.0 - smoothstep(-aa, aa, d);
  if (alpha <= 0.0) { discard; }
  return vec4<f32>(in.color.rgb * alpha, in.color.a * alpha);
}
`;
