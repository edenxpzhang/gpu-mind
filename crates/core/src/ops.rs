/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
// Operation log entries. Used as the unified entry point for all mutations,
// enabling Command-Pattern undo/redo and (future) CRDT integration.

use serde::{Deserialize, Serialize};

use crate::node::NodeId;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum Op {
    AddChild { parent: NodeId, text: String },
    Remove { id: NodeId },
    SetText { id: NodeId, text: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub enum OpResult {
    Created { id: NodeId },
    Removed,
    Updated,
    Failed { reason: String },
}
