/**
 * @generated-by AI: edenxpzhang
 * @generated-date 2026-05-11
 */
// Geometry primitives, hit-testing, and spatial indices.
//
// M0 ships a simple Quadtree-style linear scan suitable for small scenes;
// the R-Tree backed implementation will land in M2.

pub mod aabb;
pub mod hit_test;

pub use aabb::Aabb;
pub use hit_test::{HitResult, hit_test};
