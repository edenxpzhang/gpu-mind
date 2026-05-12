/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
// Hit testing.
//
// M0: linear scan, good enough for prototyping under 1k nodes.
/// M2: switch to R-Tree backed spatial index for log-N queries.

use glam::Vec2;
use gpu_mind_core::{NodeId, Scene};

use crate::aabb::Aabb;

#[derive(Debug, Clone, Copy)]
pub struct HitResult {
    pub node: NodeId,
}

/// Returns the topmost node whose bounding box contains `point`.
pub fn hit_test(scene: &Scene, point: Vec2) -> Option<HitResult> {
    // Iterate in reverse insertion order so newer nodes win in case of overlap.
    let mut found: Option<NodeId> = None;
    for (id, node) in scene.nodes.iter() {
        let bb = Aabb::from_pos_size(node.position, node.size);
        if bb.contains_point(point) {
            found = Some(id);
        }
    }
    found.map(|node| HitResult { node })
}
