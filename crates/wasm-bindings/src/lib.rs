/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
// WebAssembly bindings for the GPUMind core.
//
// The JS side instantiates a single `GPUMindEngine` per document. All
// mutations go through `apply_op_json`. Render data is fetched as raw byte
// views (`node_instances`, `connection_instances`) which JS uploads to
/// WebGPU buffers without a copy.

use glam::Vec2;
use gpu_mind_core::{NodeId, Scene};
use gpu_mind_geometry::hit_test as geom_hit_test;
use gpu_mind_layout::{LayoutOptions, layout_tree};
use gpu_mind_renderer::{InstanceBuffers, build_instances};
use slotmap::Key;
use wasm_bindgen::prelude::*;

#[wasm_bindgen(start)]
pub fn __init() {
    console_error_panic_hook::set_once();
}

/// Public engine handle exposed to JS.
#[wasm_bindgen]
pub struct GPUMindEngine {
    scene: Scene,
    opts: LayoutOptions,
    cache: InstanceBuffers,
    cache_dirty: bool,
}

#[wasm_bindgen]
impl GPUMindEngine {
    /// Create a new engine with a single root node.
    #[wasm_bindgen(constructor)]
    pub fn new(root_text: String) -> Self {
        Self {
            scene: Scene::with_root(root_text),
            opts: LayoutOptions::default(),
            cache: InstanceBuffers::default(),
            cache_dirty: true,
        }
    }

    /// Select a node by its id. Deselects previously selected nodes.
    #[wasm_bindgen(js_name = selectNode)]
    pub fn select_node(&mut self, node_key: u64) {
        // First, deselect all nodes
        for (_id, node) in self.scene.nodes.iter_mut() {
            node.selected = false;
        }
        // Then select the specified node
        let node_id = decode_id(node_key);
        if let Some(node) = self.scene.nodes.get_mut(node_id) {
            node.selected = true;
            self.cache_dirty = true;
        }
    }

    /// Deselect a node by its id.
    #[wasm_bindgen(js_name = deselectNode)]
    pub fn deselect_node(&mut self, node_key: u64) {
        let node_id = decode_id(node_key);
        if let Some(node) = self.scene.nodes.get_mut(node_id) {
            node.selected = false;
            self.cache_dirty = true;
        }
    }

    /// Clear all selections.
    #[wasm_bindgen(js_name = clearSelection)]
    pub fn clear_selection(&mut self) {
        for (_id, node) in self.scene.nodes.iter_mut() {
            node.selected = false;
        }
        self.cache_dirty = true;
    }

    /// Add a child to the given parent (encoded as `slotmap` u64 key).
    /// Returns the new node's encoded id, or 0 if parent is invalid.
    #[wasm_bindgen(js_name = addChild)]
    pub fn add_child(&mut self, parent_key: u64, text: String) -> u64 {
        let parent = decode_id(parent_key);
        match self.scene.add_child(parent, text) {
            Some(id) => {
                self.cache_dirty = true;
                encode_id(id)
            }
            None => 0,
        }
    }

    /// Returns the root node id.
    #[wasm_bindgen(js_name = rootId)]
    pub fn root_id(&self) -> u64 {
        self.scene.root.map(encode_id).unwrap_or(0)
    }

    /// Total node count.
    #[wasm_bindgen(js_name = nodeCount)]
    pub fn node_count(&self) -> usize {
        self.scene.len()
    }

    /// Re-run the layout algorithm. Returns the bounding box as
    /// `[minX, minY, maxX, maxY]`.
    #[wasm_bindgen]
    pub fn layout(&mut self) -> Vec<f32> {
        let (min, max) = layout_tree(&mut self.scene, &self.opts);
        self.cache_dirty = true;
        vec![min.x, min.y, max.x, max.y]
    }

    /// Hit-test a single point. Returns the node id, or 0 if no hit.
    #[wasm_bindgen(js_name = hitTest)]
    pub fn hit_test(&self, x: f32, y: f32) -> u64 {
        geom_hit_test(&self.scene, Vec2::new(x, y))
            .map(|h| encode_id(h.node))
            .unwrap_or(0)
    }

    /// Rebuild GPU instance buffers if dirty.
    #[wasm_bindgen(js_name = rebuildInstances)]
    pub fn rebuild_instances(&mut self) {
        if self.cache_dirty {
            self.cache = build_instances(&self.scene);
            self.cache_dirty = false;
        }
    }

    /// Raw bytes of the node instance buffer (zero-copy view into wasm memory).
    #[wasm_bindgen(js_name = nodeInstancesBytes)]
    pub fn node_instances_bytes(&self) -> Vec<u8> {
        bytemuck::cast_slice(&self.cache.nodes).to_vec()
    }

    /// Raw bytes of the connection instance buffer.
    #[wasm_bindgen(js_name = connectionInstancesBytes)]
    pub fn connection_instances_bytes(&self) -> Vec<u8> {
        bytemuck::cast_slice(&self.cache.connections).to_vec()
    }

    #[wasm_bindgen(js_name = nodeInstanceCount)]
    pub fn node_instance_count(&self) -> usize {
        self.cache.nodes.len()
    }

    #[wasm_bindgen(js_name = connectionInstanceCount)]
    pub fn connection_instance_count(&self) -> usize {
        self.cache.connections.len()
    }

    /// Build the entire tree from a JS array of { parentIdx, text } objects.
    /// `parentIdx` is the index of the parent in the input array (-1 or 0 = root).
    /// The first element's parent is ignored (it becomes the root's child).
    /// Returns the total number of nodes created.
    #[wasm_bindgen(js_name = buildTreeFromJson)]
    pub fn build_tree_from_json(&mut self, root_text: String, js_items: js_sys::Array) -> usize {
        let mut items: Vec<(Option<u64>, String)> = Vec::with_capacity(js_items.length() as usize);
        for i in 0..js_items.length() {
            let obj = js_sys::Object::from(js_items.get(i));
            let parent_idx = js_sys::Reflect::get(&obj, &"parentIdx".into())
                .ok()
                .and_then(|v| {
                    if v.is_undefined() || v.is_null() {
                        None
                    } else {
                        Some(v.as_f64().unwrap_or(-1.0) as i64)
                    }
                })
                .filter(|&idx| idx >= 0)
                .map(|idx| idx as u64);
            let text = js_sys::Reflect::get(&obj, &"text".into())
                .ok()
                .and_then(|v| v.as_string())
                .unwrap_or_default();
            items.push((parent_idx, text));
        }
        self.scene.build_tree(root_text, &items)
    }
}

/// SlotMap keys are 64 bits. Round-trip them as u64 over the JS boundary.
fn encode_id(id: NodeId) -> u64 {
    let raw: slotmap::KeyData = id.data();
    raw.as_ffi()
}

fn decode_id(raw: u64) -> NodeId {
    let data = slotmap::KeyData::from_ffi(raw);
    NodeId::from(data)
}
