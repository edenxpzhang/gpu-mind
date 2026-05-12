# GPUMind 技术方案

## 1. 项目概述

### 1.1 项目简介

GPUMind 是一个高性能思维导图引擎，旨在通过现代化的 Web 技术栈提供流畅的用户体验。项目采用 **WebGPU + WebAssembly + Web Worker** 的三层架构设计，目标是在浏览器中实现 **60 FPS 渲染 100,000 个节点**的高性能表现。

### 1.2 项目状态

- **当前状态**：Pre-alpha，活跃开发中
- **生产就绪**：否
- **许可证**：MIT
- **作者**：edenxpzhang

### 1.3 核心特性

- 🚀 **WebGPU 渲染管线**：无降级方案，仅支持现代浏览器
- 🦀 **Rust + WASM 核心**：用于布局计算、命中测试和场景图管理
- 🧵 **离主线程运行**：通过 OffscreenCanvas + Web Worker 实现
- 📦 **框架无关**：提供 TypeScript SDK，支持 React/Vue 封装（规划中）
- ⚡ **高性能目标**：100,000 节点下保持 60 FPS
- 📝 **文本渲染**：通过运行时 MSDF + LRU atlas 支持英文和 CJK 字符

## 2. 技术架构

### 2.1 整体架构图

```
┌─────────────────────────────────────┐
│      Main Thread (UI)               │
│   public SDK · DOM events           │
└──────────────┬──────────────────────┘
               │ postMessage / SAB
┌──────────────▼──────────────────────┐
│      Web Worker                     │
│   ┌───────────────────────────────┐ │
│   │  WASM Core (Rust)             │ │
│   │  scene · layout · hit-test    │ │
│   └───────────┬───────────────────┘ │
│   ┌───────────▼───────────────────┐ │
│   │  WebGPU Renderer              │ │
│   │  via OffscreenCanvas          │ │
│   └───────────────────────────────┘ │
└─────────────────────────────────────┘
```

### 2.2 技术栈

#### 2.2.1 前端层
- **语言**：TypeScript 5.6+
- **构建工具**：Vite 5.4+
- **包管理**：pnpm 9+
- **测试框架**：Vitest 2.1+

#### 2.2.2 核心引擎层
- **语言**：Rust 1.78+ (edition 2021)
- **WASM 工具链**：wasm-pack
- **目标**：wasm32-unknown-unknown

#### 2.2.3 渲染层
- **API**：WebGPU
- **Canvas**：OffscreenCanvas
- **线程模型**：Web Worker

### 2.3 目录结构

```
gpu-mind/
├── crates/                 # Rust workspace
│   ├── core/              # 场景图、节点模型
│   ├── layout/            # Buchheim's Walker 树布局算法
│   ├── geometry/          # AABB、命中测试、空间索引
│   ├── renderer/          # GPU 实例缓冲区准备
│   └── wasm-bindings/     # JS 接口的 wasm-bindgen 入口
├── packages/
│   └── core/             # @gpu-mind/core (TS + 打包的 WASM)
├── apps/
│   └── playground/        # 本地开发演示
├── Cargo.toml             # Rust workspace 配置
├── package.json           # Node.js 项目配置
├── pnpm-workspace.yaml    # pnpm workspace 配置
├── biome.json             # Biome 代码格式化配置
├── README.md              # 项目说明文档
├── DEVELOPMENT.md         # 开发环境搭建指南
├── ROADMAP.md             # 项目路线图
└── tsconfig.base.json     # TypeScript 基础配置
```

## 3. 核心模块设计

### 3.1 Rust Crates（核心引擎）

#### 3.1.1 gpu-mind-core（场景图管理）

**职责**：管理思维导图的场景图，作为所有节点的唯一数据源（Source of Truth）。

**核心数据结构**：

```rust
// 节点 ID：分代索引，避免悬空引用
new_key_type! {
    pub struct NodeId;
}

// 节点类型
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum NodeKind {
    Root,      // 根节点
    Topic,     // 主题节点
    SubTopic,  // 子主题节点
}

// 节点模型
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Node {
    pub kind: NodeKind,
    pub text: String,
    pub position: Vec2,      // 布局计算的位置（左上角），场景坐标
    pub size: Vec2,          // 布局计算的大小
    pub parent: Option<NodeId>,
    pub children: Vec<NodeId>,
    pub dirty: bool,         // 布局脏标记
}

// 场景图
#[derive(Debug, Default)]
pub struct Scene {
    pub nodes: SlotMap<NodeId, Node>,  // 使用 SlotMap 存储节点
    pub root: Option<NodeId>,          // 根节点 ID
    pub dirty_subtrees: Vec<NodeId>,   // 需要重新布局的子树
}
```

**设计亮点**：

1. **SlotMap 存储**：使用 `slotmap` crate 的分代索引（Generational Index）存储节点，确保：
   - 缓存友好：连续内存布局
   - 安全性：防止悬空引用
   - 快速查找：O(1) 时间复杂度

2. **脏标记机制**：只在需要时重新布局，避免不必要的计算

3. **序列化支持**：NodeId 实现 Serialize/Deserialize，方便持久化

**关键方法**：

- `Scene::with_root(text)`：创建带根节点的场景
- `Scene::add_child(parent, text)`：添加子节点
- `Scene::remove(id)`：删除节点及其子树
- `Scene::set_text(id, text)`：设置节点文本
- `Scene::mark_dirty(id)`：标记节点及其祖先需要重新布局

#### 3.1.2 mindcanvas-layout（布局算法）

**职责**：实现 Buchheim's Walker 树布局算法，计算所有节点的位置。

**算法选择**：Buchheim's improved Walker algorithm (2002)
- **时间复杂度**：O(n)
- **空间复杂度**：O(n)
- **参考资料**：Buchheim, C., Jünger, M., & Leipert, S. (2002). "Improving Walker's Algorithm to Run in Linear Time."

**核心函数**：

```rust
/// 布局整个场景树
/// 原地修改每个节点的 position 字段
/// 返回最终布局的边界框 (min, max)
pub fn layout_tree(scene: &mut Scene, opts: &LayoutOptions) -> (Vec2, Vec2)
```

**布局选项**：

```rust
pub struct LayoutOptions {
    pub direction: LayoutDirection,  // 布局方向
    pub level_gap: f32,             // 层级间距
    pub sibling_gap: f32,           // 兄弟节点间距
}

pub enum LayoutDirection {
    LogicalRight,  // 逻辑右向（默认）
    LogicalLeft,   // 逻辑左向
    Radial,        // 径向（M2 实现）
}
```

**当前实现状态**：
- ✅ M0：基础实现，O(n²) 最坏情况
- 🔄 M2：将升级为完整的 thread/contour/shift 机制，达到 O(n)

#### 3.1.3 mindcanvas-geometry（几何计算）

**职责**：提供几何原语、命中测试和空间索引。

**核心功能**：

1. **AABB（轴对齐边界框）**：
   ```rust
   pub struct Aabb {
       pub min: Vec2,
       pub max: Vec2,
   }
   
   impl Aabb {
       pub fn from_pos_size(pos: Vec2, size: Vec2) -> Self;
       pub fn contains_point(&self, p: Vec2) -> bool;
   }
   ```

2. **命中测试**：
   ```rust
   /// 返回包含 point 的最顶层节点
   pub fn hit_test(scene: &Scene, point: Vec2) -> Option<HitResult>
   ```

**当前实现状态**：
- ✅ M0：线性扫描，适合 < 1K 节点
- 🔄 M2：将改用 R-Tree 空间索引，实现 log-N 查询

#### 3.1.4 mindcanvas-renderer（渲染数据准备）

**职责**：生成 GPU 实例缓冲区，不直接发出 GPU 命令。

**设计理念**：
- 保持 WASM 模块小巧
- 避免引入 `wgpu`（会膨胀二进制文件约 3 MB）
- 生成紧密打包的 POD 结构体，JS 侧 WebGPU 管线消费

**核心数据结构**：

```rust
// 节点实例（40 字节）
#[repr(C)]
pub struct NodeInstance {
    pub pos: [f32; 2],           // 8 bytes
    pub size: [f32; 2],          // 8 bytes
    pub corner_radius: f32,      // 4 bytes
    pub color: [f32; 4],         // 16 bytes
    pub _pad: f32,               // 4 bytes (对齐到 16 字节)
}

// 连接线实例（48 字节）
#[repr(C)]
pub struct ConnectionInstance {
    pub from: [f32; 2],          // 8 bytes
    pub to: [f32; 2],            // 8 bytes
    pub control: [f32; 2],       // 8 bytes
    pub thickness: f32,           // 4 bytes
    pub color: [f32; 4],         // 16 bytes
    pub _pad: f32,                // 4 bytes (对齐到 16 字节)
}

// 实例缓冲区集合
pub struct InstanceBuffers {
    pub nodes: Vec<NodeInstance>,
    pub connections: Vec<ConnectionInstance>,
}
```

**核心函数**：

```rust
/// 从场景图构建实例缓冲区
pub fn build_instances(scene: &Scene) -> InstanceBuffers
```

#### 3.1.5 mindcanvas-wasm（WASM 绑定层）

**职责**：使用 wasm-bindgen 暴露 Rust 核心给 JavaScript。

**公开 API**：

```rust
#[wasm_bindgen]
pub struct MindCanvasEngine {
    scene: Scene,
    opts: LayoutOptions,
    cache: InstanceBuffers,
    cache_dirty: bool,
}

#[wasm_bindgen]
impl MindCanvasEngine {
    #[wasm_bindgen(constructor)]
    pub fn new(root_text: String) -> Self;
    
    #[wasm_bindgen(js_name = addChild)]
    pub fn add_child(&mut self, parent_key: u64, text: String) -> u64;
    
    #[wasm_bindgen(js_name = rootId)]
    pub fn root_id(&self) -> u64;
    
    #[wasm_bindgen(js_name = nodeCount)]
    pub fn node_count(&self) -> usize;
    
    #[wasm_bindgen]
    pub fn layout(&mut self) -> Vec<f32>;
    
    #[wasm_bindgen(js_name = hitTest)]
    pub fn hit_test(&self, x: f32, y: f32) -> u64;
    
    #[wasm_bindgen(js_name = rebuildInstances)]
    pub fn rebuild_instances(&mut self);
    
    #[wasm_bindgen(js_name = nodeInstancesBytes)]
    pub fn node_instances_bytes(&self) -> Vec<u8>;
    
    #[wasm_bindgen(js_name = connectionInstancesBytes)]
    pub fn connection_instances_bytes(&self) -> Vec<u8>;
}
```

**设计亮点**：

1. **零拷贝**：`node_instances_bytes()` 和 `connection_instances_bytes()` 返回 `Vec<u8>`，wasm-bindgen 会自动将其转换为 JS 的 Uint8Array，共享同一块内存，无需拷贝。

2. **SlotMap Key 编解码**：
   ```rust
   fn encode_id(id: NodeId) -> u64;  // NodeId -> u64
   fn decode_id(raw: u64) -> NodeId;  // u64 -> NodeId
   ```

### 3.2 TypeScript Packages（SDK 层）

#### 3.2.1 @mindcanvas/core（核心 SDK）

**职责**：提供框架无关的 TypeScript SDK，封装 Worker 通信和 WASM 加载。

**核心类**：

```typescript
export class MindCanvas {
  private readonly worker: Worker;
  private readonly canvas: HTMLCanvasElement;
  private seq = 0;
  private readonly pending = new Map<number, (e: EngineEvent) => void>();
  
  // 静态工厂方法
  static async create(opts: MindCanvasOptions): Promise<MindCanvas>;
  
  // 公共 API
  async addChild(text: string, parent?: NodeHandle): Promise<NodeHandle>;
  async layout(): Promise<[number, number, number, number]>;
  async render(): Promise<void>;
  async hitTest(x: number, y: number): Promise<NodeHandle | null>;
  async setText(node: NodeHandle, text: string): Promise<void>;
  async selectNode(node: NodeHandle): Promise<void>;
  async deselectNode(): Promise<void>;
  async deleteNode(node: NodeHandle): Promise<void>;
  async panCanvas(dx: number, dy: number): Promise<void>;
  async zoomCanvas(scale: number, centerX?: number, centerY?: number): Promise<void>;
  async getCanvasState(): Promise<CanvasState>;
  async getNodeInfo(node: NodeHandle): Promise<NodeInfo>;
  
  // 事件系统
  addEventListener(type: string, listener: (event: MindCanvasEvent) => void): void;
  removeEventListener(type: string, listener: (event: MindCanvasEvent) => void): void;
  
  // 销毁
  destroy(): void;
}
```

**设计亮点**：

1. **异步 API**：所有操作都是异步的，通过 `postMessage` 发送到 Worker，返回 Promise。

2. **请求-响应映射**：使用 `seq` 字段匹配请求和响应，支持并发操作。

3. **离线画布**：自动创建 `<canvas>` 元素，转移到 OffscreenCanvas 给 Worker。

#### 3.2.2 Protocol（线协议）

**职责**：定义主线程和 Worker 之间的通信协议。

**命令类型（主线程 → Worker）**：

```typescript
export type EngineCommand =
  | { type: 'init'; canvas: OffscreenCanvas; rootText: string }
  | { type: 'add-child'; parent: EncodedNodeId; text: string }
  | { type: 'layout' }
  | { type: 'hit-test'; x: number; y: number }
  | { type: 'render' }
  | { type: 'resize'; width: number; height: number }
  | { type: 'set-text'; id: EncodedNodeId; text: string }
  | { type: 'select-node'; id: EncodedNodeId }
  | { type: 'deselect-node' }
  | { type: 'delete-node'; id: EncodedNodeId }
  | { type: 'pan-canvas'; dx: number; dy: number }
  | { type: 'zoom-canvas'; scale: number; centerX?: number; centerY?: number }
  | { type: 'destroy' };
```

**事件类型（Worker → 主线程）**：

```typescript
export type EngineEvent =
  | { type: 'ready'; rootId: EncodedNodeId }
  | { type: 'child-added'; id: EncodedNodeId }
  | { type: 'layout-done'; bbox: [number, number, number, number] }
  | { type: 'hit-result'; id: EncodedNodeId }
  | { type: 'text-updated'; id: EncodedNodeId }
  | { type: 'node-selected'; id: EncodedNodeId }
  | { type: 'node-deselected' }
  | { type: 'node-deleted'; id: EncodedNodeId }
  | { type: 'canvas-panned'; dx: number; dy: number }
  | { type: 'canvas-zoomed'; scale: number }
  | { type: 'rendered'; frame: number }
  | { type: 'error'; message: string };
```

#### 3.2.3 Worker（Web Worker 实现）

**职责**：在 Web Worker 中运行 WASM 引擎和 WebGPU 渲染器。

**核心文件**：

1. **index.ts**（Worker 入口）：
   ```typescript
   self.addEventListener('message', async (ev: MessageEvent<MainToWorkerMessage>) => {
     const { seq, cmd } = ev.data;
     try {
       const evt = await dispatch(cmd);
       reply(seq, evt);
     } catch (e) {
       reply(seq, { type: 'error', message: (e as Error).message });
     }
   });
   ```

2. **Renderer.ts**（WebGPU 渲染器）：
   - 拥有 GPUDevice、GPUCanvasContext
   - 管理两个渲染管线：连接线管线、节点管线
   - 接收 WASM 引擎生成的实例缓冲区，上传到 GPU
   - 执行渲染命令

3. **wasm-loader.ts**（WASM 加载器）：
   - 动态导入 WASM 模块
   - 实例化 MindCanvasEngine

**渲染管线设计**：

1. **连接线管线**：
   - 每个边一个实例
   - SDF-AA（有向距离场抗锯齿）线条
   - 4 顶点三角形条带

2. **节点管线**：
   - 每个节点一个实例
   - SDF 圆角矩形
   - 4 顶点三角形条带

**渲染顺序**：连接线先渲染，节点后渲染（圆角矩形覆盖在连线上方）

### 3.3 数据流设计

#### 3.3.1 典型操作流程（添加子节点）

```
用户点击 "+" 按钮
    ↓
MindCanvas.addChild(text, parent)  [主线程]
    ↓ postMessage({ type: 'add-child', parent, text })
Worker.dispatch(cmd)  [Worker]
    ↓ engine.addChild(parent, text)  [WASM]
MindCanvasEngine::add_child()  [Rust]
    ↓ 修改 Scene，标记脏
返回新节点 ID
    ↓ postMessage({ type: 'child-added', id })
MindCanvas.render()  [主线程]
    ↓ postMessage({ type: 'render' })
Worker.dispatch({ type: 'render' })  [Worker]
    ↓ engine.rebuildInstances()  [WASM]
    ↓ renderer.draw(nodeBytes, nodeCount, connBytes, connCount)  [WebGPU]
渲染到 OffscreenCanvas
    ↓ postMessage({ type: 'rendered', frame })
更新完成
```

#### 3.3.2 渲染循环

```
1. 主线程调用 mindCanvas.render()
2. Worker 接收 'render' 命令
3. 调用 engine.rebuildInstances() 重新构建实例缓冲区（如果脏）
4. 调用 renderer.draw() 渲染到 OffscreenCanvas
5. 返回 'rendered' 事件
```

### 3.4 性能优化策略

#### 3.4.1 离主线程渲染

- **问题**：主线程繁忙会导致卡顿
- **解决方案**：使用 OffscreenCanvas + Web Worker
- **效果**：渲染不阻塞 UI 交互

#### 3.4.2 WASM 加速

- **问题**：JavaScript 计算性能有限
- **解决方案**：Rust 编译为 WebAssembly
- **效果**：计算性能接近原生代码

#### 3.4.3 实例渲染

- **问题**：每个节点单独绘制调用开销大
- **解决方案**：WebGPU 实例渲染
- **效果**：一次 draw call 绘制所有节点

#### 3.4.4 零拷贝

- **问题**：WASM 内存复制到 JS 开销大
- **解决方案**：wasm-bindgen 自动共享内存
- **效果**：无需拷贝，直接访问

#### 3.4.5 脏标记

- **问题**：每次都重新布局浪费性能
- **解决方案**：脏标记机制，只重新布局脏子树
- **效果**：局部更新，性能更优

## 4. 开发环境搭建

### 4.1 前置要求

| 工具 | 版本 | 用途 |
|------|------|------|
| Node.js | ≥ 18 | TypeScript 工具链 |
| pnpm | ≥ 9 | Workspace 管理器 |
| Rust | stable (≥ 1.78) | 核心引擎 |
| wasm-pack | latest | Rust → WASM 编译 |

### 4.2 安装步骤

#### 4.2.1 安装 Rust 工具链

```bash
# 安装 Rustup（如果还没有）
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh

# 添加 wasm32 目标
rustup target add wasm32-unknown-unknown

# 安装 wasm-pack
cargo install wasm-pack
```

#### 4.2.2 克隆项目并安装依赖

```bash
# 克隆项目
git clone https://github.com/edenxpzhang/mindcanvas.git
cd mindcanvas

# 安装 Node.js 依赖
pnpm install

# 构建 WASM（约 30 秒，生成 packages/core/wasm/*）
pnpm build:wasm

# 启动开发服务器（自动重建 TypeScript）
pnpm dev
```

### 4.3 常用命令

| 命令 | 用途 |
|------|------|
| `pnpm build:wasm` | 编译 Rust → WASM |
| `pnpm build` | 构建所有 packages |
| `pnpm dev` | 启动 playground（http://localhost:5173） |
| `pnpm test` | 运行单元测试和基准测试 |
| `cargo test --workspace --exclude mindcanvas-wasm` | 仅运行 Rust 测试 |
| `cargo clippy --workspace --all-targets` | Rust 代码检查 |
| `pnpm lint` | Biome 代码检查和格式化 |
| `pnpm format` | Biome 格式化代码 |
| `pnpm clean` | 清理构建产物和 node_modules |

## 5. 路线图（Roadmap）

### 5.1 里程碑

| 里程碑 | 状态 | 描述 |
|--------|------|------|
| **M0** Scaffold | 🟡 进行中 | Monorepo + Rust workspace + WASM 构建流水线 |
| **M1** Render MVP | ⬜ 待开始 | 通过 OffscreenCanvas 在 Worker 中渲染 WebGPU 三角形/矩形 |
| **M2** Scene & Layout | ⬜ 待开始 | Slot-map 场景图 + Buchheim's Walker 布局 |
| **M3** Interaction | ⬜ 待开始 | 平移/缩放、命中测试、拖拽、键盘操作 |
| **M4** Text Editor | ⬜ 待开始 | DOM 覆盖层编辑、MSDF 渲染、英文 + CJK |
| **M5** Persistence | ⬜ 待开始 | JSON / Markdown / OPML 导入导出 |
| **M6** Collaboration | ⬜ 待开始 | Yjs CRDT 集成 |
| **M7** Framework Adapters | ⬜ 待开始 | React / Vue 封装 |
| **M8** Docs & v1.0 | ⬜ 待开始 | VitePress 文档、npm 发布 |

### 5.2 v1 非目标

- ❌ WebGL2 降级方案
- ❌ 富文本格式（粗体/斜体/颜色 per character）
- ❌ 从右到左脚本（阿拉伯语、希伯来语）
- ❌ 复杂文本整形（印度语、泰语）

## 6. 浏览器兼容性

### 6.1 最低要求（v1）

| 特性 | 最低版本 |
|------|----------|
| WebGPU | Chrome / Edge **113+** · Safari **17.4+** · Firefox **121+** (需开启标志) |
| OffscreenCanvas | Chrome **69+** · Firefox **105+** · Safari **16.4+** |
| WebAssembly | 所有现代浏览器 |
| SharedArrayBuffer (可选) | 需要 COOP/COEP 头 |

### 6.2 兼容性说明

⚠️ **本项目不提供 WebGL2 降级方案**。如果您的目标用户使用旧版浏览器，这个库不适合您。

## 7. 性能目标

### 7.1 渲染性能

- **目标**：100,000 节点下保持 60 FPS
- **测量指标**：
  - 帧率（FPS）
  - 布局计算时间（ms）
  - 渲染时间（ms）
  - 内存占用（MB）

### 7.2 性能指标

| 操作 | 目标时间 | 当前状态 |
|------|----------|----------|
| 初始化 | < 100ms | 🔄 待测量 |
| 添加节点 | < 10ms | 🔄 待测量 |
| 删除节点 | < 10ms | 🔄 待测量 |
| 布局计算（1K 节点） | < 50ms | 🔄 待测量 |
| 布局计算（10K 节点） | < 500ms | 🔄 待测量 |
| 布局计算（100K 节点） | < 5s | 🔄 待测量 |
| 命中测试（1K 节点） | < 1ms | 🔄 待测量 |
| 命中测试（10K 节点） | < 10ms | 🔄 待测量 |

## 8. 测试策略

### 8.1 单元测试

#### 8.1.1 Rust 测试

```bash
# 运行所有 Rust 测试（排除 wasm 包）
cargo test --workspace --exclude mindcanvas-wasm
```

**测试覆盖**：
- ✅ Scene::with_root / add_child / remove
- ✅ layout_tree 基本功能
- 🔄 hit_test 基本功能
- 🔄 build_instances 基本功能

#### 8.1.2 TypeScript 测试

```bash
# 运行所有 TypeScript 测试
pnpm test
```

**测试覆盖**：
- 🔄 MindCanvas 类基本功能
- 🔄 Protocol 序列化/反序列化
- 🔄 Worker 消息处理

### 8.2 集成测试

- 🔄 端到端渲染测试
- 🔄 性能基准测试
- 🔄 内存泄漏测试

### 8.3 基准测试

```bash
# 运行基准测试
cargo bench  # 🔄 规划中
```

**基准测试指标**：
- 布局计算时间 vs 节点数
- 命中测试时间 vs 节点数
- 渲染时间 vs 节点数
- 内存占用 vs 节点数

## 9. 部署和发布

### 9.1 打包

#### 9.1.1 npm 包结构

```
@mindcanvas/core@0.0.1/
├── dist/
│   ├── index.esm.js       # ES Module 入口
│   ├── index.cjs.js       # CommonJS 入口
│   └── types.d.ts         # TypeScript 类型定义
├── wasm/
│   ├── mindcanvas_wasm_bg.wasm  # WASM 二进制
│   └── mindcanvas_wasm.js       # WASM JS 胶水代码
├── README.md
└── package.json
```

#### 9.1.2 构建流程

```bash
# 1. 构建 WASM
pnpm build:wasm

# 2. 构建 TypeScript
pnpm build

# 3. 打包 npm 包
pnpm pack
```

### 9.2 发布流程

⚠️ **当前项目处于 pre-alpha 阶段，尚未准备好发布到 npm。**

**未来发布流程**（规划中）：

1. 使用 Changesets 管理版本和 Changelog
2. GitHub Actions 自动发布到 npm
3. 发布前运行完整测试套件
4. 生成 API 文档

## 10. 贡献指南

### 10.1 代码风格

#### 10.1.1 Rust 代码

- 遵循 Rust 官方风格指南
- 使用 `cargo clippy` 进行代码检查
- 使用 `rustfmt` 格式化代码

#### 10.1.2 TypeScript 代码

- 使用 Biome 进行代码检查和格式化
- 遵循 TypeScript 官方风格指南
- 使用 ESLint（可选）

### 10.2 提交规范

遵循 Conventional Commits 规范：

```
<type>(<scope>): <subject>

<body>

<footer>
```

**类型**：
- `feat`：新功能
- `fix`：修复 bug
- `docs`：文档更新
- `style`：代码格式（不影响功能）
- `refactor`：重构
- `perf`：性能优化
- `test`：测试相关
- `chore`：构建/工具相关

**示例**：

```
feat(core): add delete node functionality

Implement node deletion with subtree removal.
Update Scene::remove() to iteratively collect descendants.

Closes #123
```

### 10.3 Pull Request 流程

1. Fork 项目
2. 创建功能分支 (`git checkout -b feat/my-feature`)
3. 提交更改 (`git commit -am 'feat(scope): add some feature'`)
4. 推送到分支 (`git push origin feat/my-feature`)
5. 创建 Pull Request
6. 等待代码审查
7. 合并到主分支

## 11. 故障排除

### 11.1 常见问题

#### 11.1.1 WASM 构建失败

**问题**：`pnpm build:wasm` 失败

**解决方案**：
1. 检查 Rust 版本：`rustc --version`（需要 ≥ 1.78）
2. 检查 wasm-pack：`wasm-pack --version`
3. 添加 wasm32 目标：`rustup target add wasm32-unknown-unknown`
4. 清理缓存：`cargo clean`

#### 11.1.2 WebGPU 不可用

**问题**：浏览器不支持 WebGPU

**解决方案**：
1. Chrome/Edge：确保版本 ≥ 113
2. Safari：确保版本 ≥ 17.4
3. Firefox：在 `about:config` 中启用 `dom.webgpu.enabled`
4. 检查 `navigator.gpu` 是否存在

#### 11.1.3 OffscreenCanvas 不可用

**问题**：浏览器不支持 OffscreenCanvas

**解决方案**：
1. Chrome：确保版本 ≥ 69
2. Firefox：确保版本 ≥ 105
3. Safari：确保版本 ≥ 16.4

### 11.2 调试技巧

#### 11.2.1 Rust 调试

```bash
# 启用 panic 信息
RUST_BACKTRACE=1 cargo test

# 使用 println! 调试
println!("Debug: {:?}", variable);

# 使用 log  crate
log::info!("Info message");
log::debug!("Debug message");
```

#### 11.2.2 TypeScript 调试

```typescript
// 使用 console.log 调试
console.log('Debug:', variable);

// 使用 debugger 语句
debugger;

// 在 Chrome DevTools 中设置断点
```

#### 11.2.3 Worker 调试

```typescript
// 在 Worker 中调试
self.addEventListener('message', (ev) => {
  console.log('Worker received:', ev.data);
  // ...
});

// 使用 Chrome DevTools
// 1. 打开 chrome://inspect/#workers
// 2. 点击 "inspect" 链接
```

## 12. 参考资源

### 12.1 相关论文

1. Buchheim, C., Jünger, M., & Leipert, S. (2002). "Improving Walker's Algorithm to Run in Linear Time." *Graph Drawing*, 344-353.

### 12.2 技术文档

1. WebGPU Specification: https://www.w3.org/TR/webgpu/
2. WebAssembly Specification: https://webassembly.github.io/spec/
3. wasm-bindgen Guide: https://rustwasm.github.io/wasm-bindgen/
4. SlotMap Documentation: https://docs.rs/slotmap/

### 12.3 灵感来源

1. Figma's rendering architecture
2. Excalidraw
3. tldraw

## 13. 许可证

MIT License

Copyright (c) 2024 edenxpzhang

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
