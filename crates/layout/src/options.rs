/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
  /// Layout configuration.

#[derive(Debug, Clone, Copy)]
pub enum LayoutDirection {
    /// Classical mind-map: root at left, children grow rightward.
    LogicalRight,
    /// Mirrored: root at right, children grow leftward.
    LogicalLeft,
    /// Children fan out radially from the root.
    Radial,
}

#[derive(Debug, Clone, Copy)]
pub struct LayoutOptions {
    pub direction: LayoutDirection,
    /// Horizontal gap between sibling levels.
    pub level_gap: f32,
    /// Vertical gap between sibling nodes.
    pub sibling_gap: f32,
}

impl Default for LayoutOptions {
    fn default() -> Self {
        Self {
            direction: LayoutDirection::LogicalRight,
            level_gap: 60.0,
            sibling_gap: 12.0,
        }
    }
}
