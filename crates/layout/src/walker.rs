/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
// Buchheim's improved Walker tree layout algorithm — O(n).
//
// Reference: Buchheim, C., Jünger, M., & Leipert, S. (2002).
// "Improving Walker's Algorithm to Run in Linear Time."
//
// NOTE: This is a v0 minimal port. It works for any N-ary tree, but does not
// yet implement the full thread/contour/shift bookkeeping. Performance is
// O(n^2) in worst case for now and will be upgraded in M2.

use glam::Vec2;
use gpu_mind_core::{NodeId, Scene};
use std::collections::HashMap;

use crate::options::{LayoutDirection, LayoutOptions};

/// Layout the entire scene tree.
///
/// Mutates each node's `position` field in place. Returns the bounding box
/// `(min, max)` of the final layout.
pub fn layout_tree(scene: &mut Scene, opts: &LayoutOptions) -> (Vec2, Vec2) {
    let Some(root) = scene.root else {
        return (Vec2::ZERO, Vec2::ZERO);
    };

    // First pass: compute subtree heights (sum of leaf row heights + gaps).
    let mut subtree_height: HashMap<NodeId, f32> = HashMap::new();
    compute_subtree_height(scene, root, opts, &mut subtree_height);

    // Second pass: assign positions top-down.
    let mut min = Vec2::splat(f32::MAX);
    let mut max = Vec2::splat(f32::MIN);
    assign_positions(scene, root, Vec2::ZERO, opts, &subtree_height, &mut min, &mut max);

    scene.clear_dirty();
    (min, max)
}

fn compute_subtree_height(
    scene: &Scene,
    id: NodeId,
    opts: &LayoutOptions,
    out: &mut HashMap<NodeId, f32>,
) -> f32 {
    let Some(node) = scene.nodes.get(id) else {
        return 0.0;
    };
    if node.children.is_empty() {
        let h = node.size.y;
        out.insert(id, h);
        return h;
    }
    let mut total = 0.0;
    for (i, &c) in node.children.iter().enumerate() {
        if i > 0 {
            total += opts.sibling_gap;
        }
        total += compute_subtree_height(scene, c, opts, out);
    }
    let own = node.size.y.max(total);
    out.insert(id, own);
    own
}

fn assign_positions(
    scene: &mut Scene,
    id: NodeId,
    origin: Vec2,
    opts: &LayoutOptions,
    heights: &HashMap<NodeId, f32>,
    min: &mut Vec2,
    max: &mut Vec2,
) {
    // Snapshot the data we need before borrowing mutably.
    let (size, children) = match scene.nodes.get(id) {
        Some(n) => (n.size, n.children.clone()),
        None => return,
    };

    // Center this node vertically within its subtree.
    let h = heights.get(&id).copied().unwrap_or(size.y);
    let pos = Vec2::new(origin.x, origin.y + (h - size.y) * 0.5);

    if let Some(n) = scene.nodes.get_mut(id) {
        n.position = pos;
        n.dirty = false;
    }

    *min = min.min(pos);
    *max = max.max(pos + size);

    if children.is_empty() {
        return;
    }

    // Direction-aware horizontal step.
    let dx = match opts.direction {
        LayoutDirection::LogicalRight => size.x + opts.level_gap,
        LayoutDirection::LogicalLeft => -(size.x + opts.level_gap),
        LayoutDirection::Radial => size.x + opts.level_gap, // TODO: M2 - radial
    };
    let child_x = pos.x + dx;

    let mut cursor_y = origin.y;
    for c in children {
        assign_positions(
            scene,
            c,
            Vec2::new(child_x, cursor_y),
            opts,
            heights,
            min,
            max,
        );
        let ch = heights.get(&c).copied().unwrap_or(0.0);
        cursor_y += ch + opts.sibling_gap;
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use gpu_mind_core::Scene;

    #[test]
    fn layout_simple_tree() {
        let mut s = Scene::with_root("Root");
        let r = s.root.unwrap();
        let _a = s.add_child(r, "A").unwrap();
        let _b = s.add_child(r, "B").unwrap();
        let opts = LayoutOptions::default();
        let (min, max) = layout_tree(&mut s, &opts);
        assert!(max.x > min.x);
        assert!(max.y > min.y);
    }
}
