/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
// Core scene graph for GPUMind.
//
// Uses a Slot-Map (arena) backed storage with generational indices to ensure
// cache-friendly iteration and safety against dangling references.

pub mod node;
pub mod scene;
pub mod ops;

pub use node::{Node, NodeId, NodeKind};
pub use scene::Scene;
pub use ops::{Op, OpResult};
