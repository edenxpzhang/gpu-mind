/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/// Scene graph - the source of truth for all nodes.

use slotmap::SlotMap;

use crate::node::{Node, NodeId, NodeKind};

#[derive(Debug, Default)]
pub struct Scene {
    pub nodes: SlotMap<NodeId, Node>,
    pub root: Option<NodeId>,
    /// Bitset-like collection of nodes whose subtree needs re-layout.
    pub dirty_subtrees: Vec<NodeId>,
}

impl Scene {
    pub fn new() -> Self {
        Self::default()
    }

    /// Initialize a new scene with a root node.
    pub fn with_root(text: impl Into<String>) -> Self {
        let mut scene = Self::default();
        let id = scene.nodes.insert(Node::new(NodeKind::Root, text));
        scene.root = Some(id);
        scene.mark_dirty(id);
        scene
    }

    pub fn add_child(&mut self, parent: NodeId, text: impl Into<String>) -> Option<NodeId> {
        if !self.nodes.contains_key(parent) {
            return None;
        }
        let mut child = Node::new(NodeKind::Topic, text);
        child.parent = Some(parent);
        let id = self.nodes.insert(child);
        if let Some(p) = self.nodes.get_mut(parent) {
            p.children.push(id);
        }
        self.mark_dirty(parent);
        Some(id)
    }

    pub fn remove(&mut self, id: NodeId) {
        // Collect descendants iteratively to avoid borrow conflicts.
        let mut stack = vec![id];
        let mut to_remove = Vec::new();
        while let Some(cur) = stack.pop() {
            if let Some(n) = self.nodes.get(cur) {
                stack.extend(n.children.iter().copied());
            }
            to_remove.push(cur);
        }
        // Detach from parent.
        if let Some(parent_id) = self.nodes.get(id).and_then(|n| n.parent) {
            if let Some(parent) = self.nodes.get_mut(parent_id) {
                parent.children.retain(|c| *c != id);
            }
            self.mark_dirty(parent_id);
        }
        for nid in to_remove {
            self.nodes.remove(nid);
        }
    }

    pub fn set_text(&mut self, id: NodeId, text: impl Into<String>) {
        if let Some(n) = self.nodes.get_mut(id) {
            n.text = text.into();
            n.dirty = true;
            self.mark_dirty(id);
        }
    }

    /// Mark a node and its ancestors as needing layout recomputation.
    pub fn mark_dirty(&mut self, id: NodeId) {
        if !self.dirty_subtrees.contains(&id) {
            self.dirty_subtrees.push(id);
        }
    }

    pub fn clear_dirty(&mut self) {
        self.dirty_subtrees.clear();
    }

    pub fn len(&self) -> usize {
        self.nodes.len()
    }

    pub fn is_empty(&self) -> bool {
        self.nodes.is_empty()
    }

    /// Build the entire tree from a flat JSON-like structure.
    /// `items` is a slice of (parent_key, text). The first item is the root
    /// (parent_key is ignored). Returns the number of nodes created.
    pub fn build_tree(&mut self, root_text: impl Into<String>, items: &[(Option<u64>, String)]) -> usize {
        self.nodes.clear();
        self.root = None;
        self.dirty_subtrees.clear();

        let root_id = self.nodes.insert(Node::new(NodeKind::Root, root_text));
        self.root = Some(root_id);
        self.mark_dirty(root_id);

        // Map: JS-side index → NodeId
        let mut id_map: Vec<NodeId> = Vec::with_capacity(items.len() + 1);
        id_map.push(root_id); // index 0 = root

        let mut count = 1usize;
        for (parent_idx, text) in items {
            let parent_id = parent_idx.and_then(|idx| id_map.get(idx as usize).copied()).unwrap_or(root_id);
            let mut child = Node::new(NodeKind::Topic, text.clone());
            child.parent = Some(parent_id);
            let id = self.nodes.insert(child);
            if let Some(p) = self.nodes.get_mut(parent_id) {
                p.children.push(id);
            }
            self.mark_dirty(parent_id);
            id_map.push(id);
            count += 1;
        }
        count
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn create_and_add_children() {
        let mut s = Scene::with_root("Root");
        let root = s.root.unwrap();
        let a = s.add_child(root, "A").unwrap();
        let _b = s.add_child(root, "B").unwrap();
        let _c = s.add_child(a, "C").unwrap();
        assert_eq!(s.len(), 4);
    }

    #[test]
    fn remove_subtree() {
        let mut s = Scene::with_root("Root");
        let root = s.root.unwrap();
        let a = s.add_child(root, "A").unwrap();
        let _c = s.add_child(a, "C").unwrap();
        s.remove(a);
        assert_eq!(s.len(), 1);
    }
}
