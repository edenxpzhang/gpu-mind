/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
// GPU instance data layouts.
//
// Layout is `#[repr(C)]` and `bytemuck::Pod` so we can ship them as raw
// bytes via `wasm-bindgen`'s `Uint8Array` view to JavaScript, which then
/// uploads them to a WebGPU vertex buffer with `bytesPerRow = stride`.

use bytemuck::{Pod, Zeroable};
use gpu_mind_core::Scene;

/// Per-node instance data. Vertex shader will use this to position a
/// unit-quad and the fragment shader will SDF-rasterize a rounded rectangle.
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct NodeInstance {
    pub pos: [f32; 2],
    pub size: [f32; 2],
    pub corner_radius: f32,
    pub selected: f32,  // 0.0 = not selected, 1.0 = selected
    pub color: [f32; 4],  // fill color
    pub border_color: [f32; 4],  // border color
}

/// Per-edge instance data describing a quadratic Bezier between parent and
/// child. Fragment shader resolves anti-aliasing analytically.
#[repr(C)]
#[derive(Debug, Clone, Copy, Pod, Zeroable)]
pub struct ConnectionInstance {
    pub start: [f32; 2],
    pub to: [f32; 2],
    pub control: [f32; 2],
    pub thickness: f32,
    pub color: [f32; 4],
    pub _pad: f32,
}

#[derive(Debug, Default)]
pub struct InstanceBuffers {
    pub nodes: Vec<NodeInstance>,
    pub connections: Vec<ConnectionInstance>,
}

/// Walk the scene and produce GPU-ready instance arrays.
pub fn build_instances(scene: &Scene) -> InstanceBuffers {
    let mut bufs = InstanceBuffers::default();
    bufs.nodes.reserve(scene.len());
    bufs.connections.reserve(scene.len());

    for (_id, node) in scene.nodes.iter() {
        // Default colors: white fill, black border
        let fill_color = [1.0, 1.0, 1.0, 1.0];
        let border_color = if node.selected {
            [0.0, 0.5, 1.0, 1.0]  // blue border if selected
        } else {
            [0.0, 0.0, 0.0, 1.0]  // black border otherwise
        };

        bufs.nodes.push(NodeInstance {
            pos: [node.position.x, node.position.y],
            size: [node.size.x, node.size.y],
            corner_radius: 6.0,
            selected: if node.selected { 1.0 } else { 0.0 },
            color: fill_color,
            border_color,
        });

        if let Some(parent_id) = node.parent {
            if let Some(parent) = scene.nodes.get(parent_id) {
                let start = parent.position + parent.size * 0.5;
                let to = node.position + node.size * 0.5;
                let control = [(start.x + to.x) * 0.5, (start.y + to.y) * 0.5];
                bufs.connections.push(ConnectionInstance {
                    start: [start.x, start.y],
                    to: [to.x, to.y],
                    control,
                    thickness: 1.5,
                    color: [0.4, 0.6, 0.8, 1.0],
                    _pad: 0.0,
                });
            }
        }
    }

    bufs
}
