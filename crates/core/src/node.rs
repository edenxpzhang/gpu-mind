/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
/// Node model.

use glam::Vec2;
use serde::{Deserialize, Serialize};
use slotmap::{new_key_type, Key};

new_key_type! {
    /// Generational index identifying a node.
    pub struct NodeId;
}

impl Serialize for NodeId {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::Serializer,
    {
        // Serialize as a u64 using as_ffi()
        let data = self.data();
        serializer.serialize_newtype_struct("NodeId", &data.as_ffi())
    }
}

impl<'de> Deserialize<'de> for NodeId {
    fn deserialize<D>(deserializer: D) -> Result<Self, D::Error>
    where
        D: serde::Deserializer<'de>,
    {
        let ffi_value = u64::deserialize(deserializer)?;
        // NodeId can be constructed from KeyData using the KeyData directly
        Ok(NodeId::from(slotmap::KeyData::from_ffi(ffi_value)))
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum NodeKind {
    Root,
    Topic,
    SubTopic,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Node {
    pub kind: NodeKind,
    pub text: String,
    /// Layout-computed position (top-left), in scene coordinates.
    #[serde(skip)]
    pub position: Vec2,
    /// Layout-computed size.
    #[serde(skip)]
    pub size: Vec2,
    pub parent: Option<NodeId>,
    pub children: Vec<NodeId>,
    /// Layout dirty flag.
    #[serde(skip)]
    pub dirty: bool,
    /// Whether this node is selected.
    #[serde(skip)]
    pub selected: bool,
}

impl Node {
    pub fn new(kind: NodeKind, text: impl Into<String>) -> Self {
        Self {
            kind,
            text: text.into(),
            position: Vec2::ZERO,
            size: Vec2::new(120.0, 36.0),
            parent: None,
            children: Vec::new(),
            dirty: true,
            selected: false,
        }
    }
}
