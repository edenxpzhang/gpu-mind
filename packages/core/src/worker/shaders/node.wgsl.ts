/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/**
 * WGSL shader for instanced rounded-rectangle nodes.
 *
 * Vertex shader expands each instance into a unit quad in world space and
 * passes a normalized `local` coordinate to the fragment shader. The
 * fragment shader uses a signed distance function for analytic anti-aliasing
 * (1px feather), giving sharp results at any zoom level without MSAA.
 */

export const NODE_SHADER = /* wgsl */ `
struct Viewport {
  width: f32,
  height: f32,
  panX: f32,
  panY: f32,
  scale: f32,
  _pad1: f32,
  _pad2: f32,
  _pad3: f32,
};

@group(0) @binding(0) var<uniform> viewport: Viewport;

struct Instance {
  @location(0) pos: vec2<f32>,
  @location(1) size: vec2<f32>,
  @location(2) corner_radius: f32,
  @location(3) selected: f32,
  @location(4) color: vec4<f32>,
  @location(5) border_color: vec4<f32>,
};

struct VsOut {
  @builtin(position) clip: vec4<f32>,
  @location(0) local: vec2<f32>,
  @location(1) half_size: vec2<f32>,
  @location(2) corner_radius: f32,
  @location(3) selected: f32,
  @location(4) color: vec4<f32>,
  @location(5) border_color: vec4<f32>,
};

@vertex
fn vs_main(inst: Instance, @builtin(vertex_index) vid: u32) -> VsOut {
  // 4-vertex triangle-strip in [0,1]
  let q = vec2<f32>(f32((vid >> 0u) & 1u), f32((vid >> 1u) & 1u));
  // World-space position of this vertex
  let world = inst.pos + q * inst.size;

  // Apply pan & zoom: screen = world * scale + pan
  let screen_x = world.x * viewport.scale + viewport.panX;
  let screen_y = world.y * viewport.scale + viewport.panY;

  // Convert screen-space px coords -> NDC [-1, 1], origin top-left
  let ndc = vec2<f32>(
    screen_x / viewport.width  * 2.0 - 1.0,
    1.0      - screen_y / viewport.height * 2.0,
  );

  var out: VsOut;
  out.clip       = vec4<f32>(ndc, 0.0, 1.0);
  out.local      = (q - vec2<f32>(0.5)) * inst.size;
  out.half_size  = inst.size * 0.5;
  out.corner_radius = inst.corner_radius;
  out.selected  = inst.selected;
  out.color     = inst.color;
  out.border_color = inst.border_color;
  return out;
}

// SDF for a rounded rectangle centered at origin.
fn sdf_rounded_box(p: vec2<f32>, b: vec2<f32>, r: f32) -> f32 {
  let q = abs(p) - b + vec2<f32>(r);
  return length(max(q, vec2<f32>(0.0))) + min(max(q.x, q.y), 0.0) - r;
}

@fragment
fn fs_main(in: VsOut) -> @location(0) vec4<f32> {
  let d = sdf_rounded_box(in.local, in.half_size, in.corner_radius);

  // Border width in pixels (screen-space, divided by scale to get world-space)
  let border_width = 2.0;

  // Determine if we're in the border region (d > -border_width) or fill region (d <= -border_width)
  let is_border = d > -border_width;

  // Choose color based on region
  var final_color: vec4<f32>;
  if (is_border) {
    final_color = in.border_color;
  } else {
    final_color = in.color;
  }

  // 1-pixel analytic AA based on distance derivative.
  let aa = fwidth(d);
  let alpha = 1.0 - smoothstep(-aa, aa, d);
  if (alpha <= 0.0) { discard; }

  return vec4<f32>(final_color.rgb * alpha, final_color.a * alpha);
}
`;
