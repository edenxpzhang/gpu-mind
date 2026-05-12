/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
// Render data preparation.
//
// This crate **does not** issue GPU commands directly. Instead it produces
// tightly packed instance buffers (POD structs) that the JS-side WebGPU
// pipeline consumes. This keeps the WASM module small and avoids dragging in
/// `wgpu` (which would balloon the binary by ~3 MB).

pub mod instance;

pub use instance::{ConnectionInstance, InstanceBuffers, NodeInstance, build_instances};
