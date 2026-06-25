# AI 在线自动生成 PPT MVP 技术实现方案

> 本文档作为 MVP 编码实施和测试验收依据。所有模块默认先服务于“输入主题或资料 -> 生成大纲 -> 生成 Deck JSON -> 在线编辑 -> 自动保存 -> 导出 PPTX/PDF”的闭环，暂不追求完整 PowerPoint 级编辑能力。

## 0. 版本和实施结论

### 0.1 当前审查结论

原方案的主方向正确：用结构化 `Deck JSON` 作为核心数据源，再由编辑器、AI 链路、导出服务共同消费。但原方案仍有几类落地缺口：

1. 技术选型存在多个可选项，无法直接指导初始化工程。
2. `Deck JSON` 缺少 `Theme`、`Background` 等被引用类型，部分字段无法验证。
3. API 只列出路径，没有请求、响应、鉴权、错误码和幂等策略。
4. AI 输出没有强制 Schema、重试和降级策略。
5. 布局引擎缺少溢出处理、字体缩放、续页策略。
6. 自动保存缺少版本冲突和恢复策略。
7. Worker 任务缺少状态机、重试、超时、并发和结果存储规则。
8. 导出缺少 Web 预览与 PPTX 坐标、字体、图片裁剪的一致性规则。
9. 测试策略不够具体，无法作为 CI 和验收清单。

本文档已经把这些内容补齐为可实施规格。

### 0.2 MVP 固定技术栈

为降低复杂度，第一版统一采用下面的确定方案，不再在实现阶段摇摆：

| 模块 | MVP 采用方案 |
|---|---|
| 前端框架 | Next.js App Router + React + TypeScript |
| UI 基础 | Tailwind CSS + 少量自定义组件 |
| 画布编辑 | react-konva + konva |
| 前端状态 | Zustand + immer |
| 表单校验 | react-hook-form + zod |
| 后端接口 | Next.js Route Handler |
| Worker | 独立 Node.js Worker 进程，共用 TypeScript 业务包 |
| 数据库 | PostgreSQL |
| ORM | Prisma |
| 队列 | BullMQ + Redis |
| 对象存储 | S3 兼容接口，开发环境可用 MinIO |
| PPTX 导出 | PptxGenJS |
| PDF 导出 | Playwright 打印 HTML 预览页 |
| AI Provider | 通过 `AIProvider` 适配器抽象，首个实现使用 OpenAI 兼容 HTTP API |
| 认证 | Auth.js Credentials Provider，邮箱 + 密码 |
| 测试 | Vitest + Testing Library + Playwright + Prisma 测试库 |
| 部署 | Docker Compose 起步，后续拆 ECS/K8s |

### 0.3 MVP 不做事项

1. 不做任意 PPTX 的高保真还原、母版编辑、动画和切换效果编辑；MVP 只支持把普通 `.pptx` 结构化导入为可编辑 Deck JSON。
2. 不做复杂动画、切页动画和音视频。
3. 不做多人实时协作。
4. 不做完整母版系统，只做模板主题和布局槽位。
5. 不做像素级 PDF 与 PPTX 完全一致，PPTX 是正式交付物，PDF 是预览交付物。
6. 不自动抓取无授权图库素材，AI 只给配图关键词或使用用户上传资产。
7. 不内置可编辑图表元素，MVP 图表需求以 AI 建议、形状和文本占位表达。

## 1. 项目目标

实现一个在线自动生成 PPT 的 MVP 产品，支持用户输入主题或上传资料，经过 AI 生成大纲、用户确认、AI 生成内容、模板排版、在线编辑、自动保存，最终导出 `.pptx` 和 `.pdf`。

核心闭环：

```text
用户输入主题或上传资料
  -> AI 生成大纲
  -> 用户确认或调整大纲
  -> AI 生成结构化页面内容
  -> 布局引擎生成 Deck JSON
  -> 在线编辑器调整
  -> 自动保存项目
  -> 异步导出 PPTX / PDF
```

MVP 成功标准：

1. 普通用户可以在 5 分钟内从一个主题生成 8 到 12 页可编辑 PPT。
2. 用户可以完成基础二次调整，包括文字、图片、位置、大小、颜色和页顺序。
3. 刷新页面后编辑内容不丢失。
4. 导出的 PPTX 可以在 Microsoft PowerPoint 和 WPS 中正常打开。
5. 导出的 PDF 可以作为预览文件交付。

## 2. 系统边界和角色

### 2.1 用户角色

| 角色 | 权限 |
|---|---|
| 未登录用户 | 只能访问登录页和公开健康检查接口 |
| 普通用户 | 管理自己的项目、资料、Deck、导出任务 |
| 管理员 | 管理公开模板、查看任务异常和系统状态 |

MVP 只实现普通用户角色。管理员页面不进入 MVP，公开模板通过数据库种子和内部脚本管理。

### 2.2 核心对象

| 对象 | 说明 |
|---|---|
| Project | 用户创建的 PPT 项目，承载标题、状态、当前 Deck |
| Deck | 一份可编辑的结构化 PPT 数据 |
| DeckVersion | 关键节点快照，用于恢复和导出追踪 |
| Template | 主题、字体、颜色、布局槽位规则 |
| Asset | 用户上传文件、图片、解析材料、导出文件 |
| Job | AI、解析、导出等异步任务 |

## 3. 总体架构

```text
Browser
  ├─ Dashboard 项目列表
  ├─ New Project 生成向导
  ├─ Outline Editor 大纲编辑
  ├─ Deck Editor 在线编辑器
  └─ Export Page 导出状态和下载

Next.js App
  ├─ Route Handlers
  ├─ Auth
  ├─ Preview Render HTML/PDF 预览页
  └─ Shared Domain Package

Worker
  ├─ parse_document
  ├─ generate_outline
  ├─ generate_deck
  ├─ export_pptx
  └─ export_pdf

Infrastructure
  ├─ PostgreSQL
  ├─ Redis
  ├─ S3/MinIO
  └─ AI Provider
```

### 3.1 包结构规范

```text
src/
  app/
    api/
    dashboard/
    projects/
    preview/
  components/
    editor/
    outline/
    template/
    ui/
  lib/
    ai/
    auth/
    deck/
    export/
    jobs/
    layout/
    storage/
    validation/
  worker/
    processors/
    worker.ts
  tests/
    fixtures/
```

关键规则：

1. `lib/deck` 存放 Deck 类型、Zod Schema、迁移函数和工具函数。
2. `lib/layout` 存放模板槽位、排版、溢出处理，前后端可复用。
3. `lib/export` 只依赖 Deck JSON，不依赖前端 Store。
4. `worker/processors` 只编排任务，不直接写 UI 逻辑。
5. API 返回值全部通过 Zod 或显式类型约束。

### 3.2 文件级模块契约

MVP 编码时按下面文件边界落地，除非有明确重构理由，不新增平行实现：

| 能力 | 主文件/目录 | 说明 |
|---|---|---|
| Deck 类型和 Schema | `src/lib/deck/schema.ts` | 导出 TypeScript 类型、Zod Schema、默认尺寸常量 |
| Deck 迁移 | `src/lib/deck/migrations.ts` | 按 `schemaVersion` 迁移旧数据 |
| Deck 工具 | `src/lib/deck/utils.ts` | 坐标换算、zIndex 排序、slide index 重排 |
| 模板定义 | `src/lib/templates/*.json` | 内置模板源文件 |
| 模板读取 | `src/lib/templates/index.ts` | 加载、校验、按 id 查询模板 |
| 布局引擎 | `src/lib/layout/build-deck.ts` | `SlideContent[] -> Deck` |
| 文本溢出 | `src/lib/layout/text-fit.ts` | 字号、行高、截断规则 |
| AI 抽象 | `src/lib/ai/provider.ts` | `AIProvider` 接口 |
| AI Mock | `src/lib/ai/mock-provider.ts` | E2E 和开发环境使用 |
| AI HTTP 实现 | `src/lib/ai/openai-compatible-provider.ts` | OpenAI 兼容接口实现 |
| Job 服务 | `src/lib/jobs/service.ts` | 创建 Job、幂等、入队 |
| Job Processor | `src/worker/processors/*.ts` | 每种 JobType 一个 processor |
| 存储服务 | `src/lib/storage/s3.ts` | 上传、下载、签名 URL |
| PPTX 导出 | `src/lib/export/pptx.ts` | Deck 到 PPTX buffer |
| PDF 导出 | `src/lib/export/pdf.ts` | Playwright 打印预览页 |
| 权限校验 | `src/lib/auth/guards.ts` | 项目、Deck、Asset、Job 权限 |
| API 响应 | `src/lib/api/response.ts` | 成功和错误响应包装 |
| 环境变量 | `src/lib/env.ts` | 服务启动时校验 env |

API 路由映射：

```text
src/app/api/projects/route.ts
src/app/api/projects/[id]/route.ts
src/app/api/ai/outline/route.ts
src/app/api/ai/deck/route.ts
src/app/api/decks/[id]/route.ts
src/app/api/assets/upload/route.ts
src/app/api/assets/[id]/content/route.ts
src/app/api/export/pptx/route.ts
src/app/api/export/pdf/route.ts
src/app/api/jobs/[id]/route.ts
src/app/api/auth/register/route.ts
```

Worker 映射：

```text
src/worker/worker.ts
src/worker/processors/parse-document.ts
src/worker/processors/generate-outline.ts
src/worker/processors/generate-deck.ts
src/worker/processors/export-pptx.ts
src/worker/processors/export-pdf.ts
```

## 4. 数据模型

### 4.1 Deck JSON 设计原则

1. Deck JSON 是唯一可编辑数据源。
2. 坐标单位统一使用 inch。
3. 页面默认 16:9 宽屏，尺寸为 `13.333 x 7.5`。
4. 所有元素必须有稳定 `id`、`zIndex`、边界框和类型。
5. AI 不直接输出精确坐标，只输出结构化内容和 `layoutHint`。
6. 布局引擎负责把内容放入模板槽位，并生成最终元素坐标。
7. 每次保存递增 `revision`，用于自动保存冲突检测。
8. 数据库 `Deck.revision` 是 revision 的事实源，`deckJson.revision` 仅作为前端展示和导出快照字段。API 返回 Deck 前必须把数据库 revision 注入 `deck.revision`，保存时以后端递增结果覆盖 `deckJson.revision`。

### 4.2 TypeScript 类型

```ts
export type Deck = {
  id: string;
  projectId: string;
  title: string;
  revision: number;
  schemaVersion: 1;
  size: SlideSize;
  theme: Theme;
  slides: Slide[];
  createdAt: string;
  updatedAt: string;
};

export type SlideSize = {
  width: 13.333;
  height: 7.5;
};

export type Theme = {
  id: string;
  name: string;
  fontFamily: string;
  fallbackFonts: string[];
  titleColor: HexColor;
  bodyColor: HexColor;
  primaryColor: HexColor;
  backgroundColor: HexColor;
};

export type SlideLayout =
  | 'cover'
  | 'section'
  | 'title-body'
  | 'two-column'
  | 'image-text'
  | 'quote'
  | 'summary'
  | 'blank';

export type Slide = {
  id: string;
  index: number;
  title?: string;
  layout: SlideLayout;
  background: Background;
  elements: DeckElement[];
  notes?: string;
};

export type Background =
  | { type: 'solid'; color: HexColor }
  | { type: 'image'; assetId: string; fit: 'cover' | 'contain'; opacity?: number };

export type DeckElement =
  | TextElement
  | ImageElement
  | ShapeElement;

export type BaseElement = {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  opacity?: number;
  zIndex: number;
  locked?: boolean;
};

export type TextElement = BaseElement & {
  type: 'text';
  role?: 'title' | 'subtitle' | 'body' | 'caption' | 'footer';
  text: string;
  fontSize: number;
  fontFamily?: string;
  color: HexColor;
  bold?: boolean;
  italic?: boolean;
  align?: 'left' | 'center' | 'right';
  verticalAlign?: 'top' | 'middle' | 'bottom';
  lineHeight?: number;
  bullet?: boolean;
};

export type ImageElement = BaseElement & {
  type: 'image';
  assetId: string;
  src: string;
  alt?: string;
  fit: 'cover' | 'contain';
  crop?: {
    x: number;
    y: number;
    w: number;
    h: number;
  };
};

export type ShapeElement = BaseElement & {
  type: 'shape';
  shape: 'rect' | 'roundRect' | 'ellipse' | 'line';
  fill?: HexColor;
  stroke?: HexColor;
  strokeWidth?: number;
  radius?: number;
};

export type HexColor = `#${string}`;
```

### 4.3 坐标换算

```ts
export const SLIDE_WIDTH_IN = 13.333;
export const SLIDE_HEIGHT_IN = 7.5;
export const PX_PER_INCH = 96;

export function inchToPx(value: number, zoom: number) {
  return value * PX_PER_INCH * zoom;
}

export function pxToInch(value: number, zoom: number) {
  return value / PX_PER_INCH / zoom;
}
```

前端渲染规则：

1. Konva Stage 逻辑尺寸为 `slideSize * PX_PER_INCH * zoom`。
2. Store 中永远保存 inch，不保存 px。
3. 拖拽、缩放结束时再把 px 转回 inch，并四舍五入到 0.001。
4. 导出 PPTX 时直接使用 inch 坐标。

### 4.4 Deck Schema 校验

必须实现 `deckSchema`、`slideSchema`、`elementSchema`。所有入口都要校验：

1. AI 生成 Deck 前后的结构校验。
2. `PATCH /api/decks/:id` 保存前校验。
3. Worker 导出前校验。
4. 从数据库读取旧数据后校验和迁移。

校验失败时返回：

```json
{
  "error": {
    "code": "INVALID_DECK_SCHEMA",
    "message": "Deck JSON 结构不合法",
    "details": []
  }
}
```

## 5. 数据库设计

### 5.1 Prisma 模型方向

```prisma
model User {
  id        String    @id @default(cuid())
  email     String    @unique
  passwordHash String
  name      String?
  role      UserRole  @default(USER)
  projects  Project[]
  assets    Asset[]
  jobs      Job[]
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt
}

model Project {
  id            String         @id @default(cuid())
  userId        String
  title         String
  status        ProjectStatus  @default(DRAFT)
  currentDeckId String?
  user          User           @relation(fields: [userId], references: [id])
  decks         Deck[]
  versions      DeckVersion[]
  assets        Asset[]
  jobs          Job[]
  createdAt     DateTime       @default(now())
  updatedAt     DateTime       @updatedAt

  @@index([userId, updatedAt])
}

model Deck {
  id        String   @id @default(cuid())
  projectId String
  revision  Int      @default(1)
  deckJson  Json
  project   Project  @relation(fields: [projectId], references: [id])
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  @@index([projectId, updatedAt])
}

model DeckVersion {
  id        String   @id @default(cuid())
  projectId String
  reason    String
  revision  Int
  deckJson  Json
  project   Project  @relation(fields: [projectId], references: [id])
  createdAt DateTime @default(now())

  @@index([projectId, createdAt])
}

model Template {
  id          String   @id
  name        String
  category    String
  previewUrl  String?
  themeJson   Json
  layoutsJson Json
  isPublic    Boolean  @default(true)
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
}

model Asset {
  id        String    @id @default(cuid())
  userId    String
  projectId String?
  type      AssetType
  fileName  String
  mimeType  String
  size      Int
  storageKey String
  url       String
  checksum  String?
  user      User      @relation(fields: [userId], references: [id])
  project   Project?  @relation(fields: [projectId], references: [id])
  documentParse DocumentParse?
  createdAt DateTime  @default(now())

  @@index([userId, createdAt])
  @@index([projectId, createdAt])
}

model DocumentParse {
  id          String    @id @default(cuid())
  assetId     String    @unique
  status      JobStatus  @default(PENDING)
  textStorageKey String?
  summaryText String?
  charCount   Int?
  errorMessage String?
  asset       Asset     @relation(fields: [assetId], references: [id])
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
}

model Job {
  id          String     @id @default(cuid())
  projectId   String?
  userId      String
  type        JobType
  status      JobStatus  @default(PENDING)
  progress    Int        @default(0)
  inputJson   Json
  outputJson  Json?
  errorCode   String?
  errorMessage String?
  attempts    Int        @default(0)
  idempotencyKey String?
  user        User       @relation(fields: [userId], references: [id])
  project     Project?   @relation(fields: [projectId], references: [id])
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
  startedAt   DateTime?
  finishedAt  DateTime?

  @@index([userId, createdAt])
  @@index([projectId, createdAt])
  @@unique([userId, idempotencyKey])
}
```

关系约束说明：

1. `Project.currentDeckId` 在 MVP 中作为冗余标识字段保存，不在 Prisma 层建立额外关系，避免和 `Project.decks` 形成双关系歧义。
2. 写入 `currentDeckId` 时必须在同一个数据库事务内校验目标 Deck 属于当前 Project。
3. `Deck.revision` 与 `deckJson.revision` 必须由 Deck API 和 Worker 统一维护，不允许前端自行递增后作为事实源。
4. `Asset.url` 保存应用内稳定访问路径，如 `/api/assets/:id/content`，不保存会过期的对象存储签名 URL。

### 5.2 枚举

```prisma
enum UserRole {
  USER
  ADMIN
}

enum ProjectStatus {
  DRAFT
  GENERATING
  READY
  EXPORTING
  FAILED
  ARCHIVED
}

enum AssetType {
  IMAGE
  DOCUMENT
  EXPORT
}

enum JobType {
  PARSE_DOCUMENT
  GENERATE_OUTLINE
  GENERATE_DECK
  EXPORT_PPTX
  EXPORT_PDF
}

enum JobStatus {
  PENDING
  RUNNING
  SUCCEEDED
  FAILED
  CANCELLED
}
```

### 5.3 数据保留策略

1. 每个项目当前 Deck 持续覆盖保存。
2. 每次 `generate_deck` 成功创建版本快照。
3. 每次导出成功创建版本快照。
4. 每个项目最多保留最近 20 个 `DeckVersion`，超出后删除最旧快照。
5. 文档解析原文写入对象存储，数据库只保存 `textStorageKey`、`summaryText` 和字符数。
6. 导出文件默认保留 30 天，MVP 可不自动清理，但要预留 `createdAt` 查询能力。

### 5.4 Project 状态流转

```text
DRAFT
  -> GENERATING
  -> READY
  -> EXPORTING
  -> READY

DRAFT / GENERATING / READY / EXPORTING
  -> FAILED

DRAFT / READY / FAILED
  -> ARCHIVED
```

规则：

1. 新项目创建后为 `DRAFT`。
2. 创建 `GENERATE_OUTLINE` 或 `GENERATE_DECK` Job 后进入 `GENERATING`。
3. `GENERATE_DECK` 成功后进入 `READY`。
4. 创建导出 Job 后进入 `EXPORTING`，导出结束后回到 `READY`。
5. 生成或导出失败时，如果项目没有可用 Deck，进入 `FAILED`；如果已有可用 Deck，保留 `READY` 并只标记 Job 失败。
6. 删除项目时进入 `ARCHIVED`。

## 6. API 设计

### 6.1 通用约定

1. 所有业务接口需要登录。
2. 所有写接口校验当前用户是否拥有项目。
3. 请求体和响应体使用 JSON。
4. 失败响应格式统一为：

```json
{
  "error": {
    "code": "ERROR_CODE",
    "message": "用户可理解的错误信息",
    "details": {}
  }
}
```

5. 异步任务创建接口支持 `Idempotency-Key` 请求头，避免重复提交。
6. 资源下载不直接暴露存储桶私有地址，返回短期签名 URL 或经过应用代理的下载地址。

#### 认证接口

1. 登录、登出、Session 查询由 Auth.js `/api/auth/*` 提供。
2. 注册使用 `POST /api/auth/register`，请求体为 `{ "email": "...", "password": "...", "name": "..." }`。
3. 密码复杂度由后端校验：至少 8 位，必须包含字母和数字。
4. MVP 不实现邮箱验证和找回密码，这两项进入 V1.1。

### 6.2 项目接口

#### POST /api/projects

请求：

```json
{
  "title": "新能源汽车行业趋势分析",
  "templateId": "business-report"
}
```

响应：

```json
{
  "project": {
    "id": "proj_1",
    "title": "新能源汽车行业趋势分析",
    "status": "DRAFT",
    "currentDeckId": null,
    "createdAt": "2026-06-23T00:00:00.000Z",
    "updatedAt": "2026-06-23T00:00:00.000Z"
  }
}
```

#### GET /api/projects

查询参数：

```text
page=1&pageSize=20&keyword=新能源
```

响应：

```json
{
  "items": [],
  "page": 1,
  "pageSize": 20,
  "total": 0
}
```

#### GET /api/projects/:id

返回项目基础信息、当前 Deck 摘要、最近任务状态。

#### PATCH /api/projects/:id

只允许修改 `title`。`status` 和 `currentDeckId` 只能由生成、导出、删除等服务端流程修改。

#### DELETE /api/projects/:id

执行软删除，把项目状态更新为 `ARCHIVED`。

### 6.3 大纲和 AI 接口

#### POST /api/ai/outline

固定异步执行，接口只创建 `GENERATE_OUTLINE` Job 并返回 `jobId`。

请求：

```json
{
  "projectId": "proj_1",
  "topic": "新能源汽车行业趋势分析",
  "audience": "公司管理层",
  "pageCount": 10,
  "tone": "专业简洁",
  "language": "zh-CN",
  "assetIds": []
}
```

响应：

```json
{
  "jobId": "job_1"
}
```

Job 成功输出：

```json
{
  "outline": {
    "title": "新能源汽车行业趋势分析",
    "audience": "公司管理层",
    "slides": [
      {
        "id": "outline_slide_1",
        "title": "行业进入结构性增长阶段",
        "purpose": "说明市场背景",
        "keyPoints": ["销量增长", "政策驱动", "供应链成熟"],
        "layoutHint": "title-body"
      }
    ]
  }
}
```

#### POST /api/ai/deck

请求：

```json
{
  "projectId": "proj_1",
  "templateId": "business-report",
  "outline": {
    "title": "新能源汽车行业趋势分析",
    "slides": []
  }
}
```

响应：

```json
{
  "jobId": "job_2"
}
```

Job 成功后：

1. 生成结构化页面内容。
2. 调用布局引擎生成 Deck JSON。
3. 在同一个 Prisma transaction 中写入 `Deck`。
4. 在同一个 transaction 中更新 `Project.currentDeckId` 和 `Project.status = READY`。
5. 在同一个 transaction 中创建 `DeckVersion`，`reason = "ai_generate"`。
6. 任一步失败时整体回滚，Job 标记为 `FAILED`，不能留下半生成项目。

### 6.4 Deck 接口

#### GET /api/decks/:id

响应：

```json
{
  "deck": {},
  "revision": 12
}
```

#### PATCH /api/decks/:id

请求：

```json
{
  "baseRevision": 12,
  "deck": {}
}
```

成功响应：

```json
{
  "deckId": "deck_1",
  "revision": 13,
  "savedAt": "2026-06-23T00:00:00.000Z"
}
```

冲突响应：

```json
{
  "error": {
    "code": "REVISION_CONFLICT",
    "message": "当前页面不是最新版本，请刷新后重试",
    "details": {
      "serverRevision": 14
    }
  }
}
```

MVP 冲突处理策略：

1. 自动保存遇到冲突时暂停保存并提示用户。
2. 不做复杂合并。
3. 用户可选择刷新加载服务器版本。

保存实现规则：

1. 使用 compare-and-set 更新：只在 `Deck.id = :id` 且 `Deck.revision = baseRevision` 时更新。
2. 更新成功后数据库 `revision = baseRevision + 1`。
3. 服务端把新 revision 写回 `deckJson.revision` 后再持久化。
4. `updateMany` 影响行数为 0 时返回 `REVISION_CONFLICT`。
5. `deck.projectId`、`deck.id`、`deck.schemaVersion` 不能被 PATCH 请求修改。

### 6.5 资产接口

#### POST /api/assets/upload

使用 `multipart/form-data`。

字段：

| 字段 | 说明 |
|---|---|
| projectId | 可选，项目内资产必须传 |
| file | 文件 |
| type | `IMAGE` 或 `DOCUMENT` |

限制：

1. 图片支持 `png`、`jpg`、`jpeg`、`webp`，单文件不超过 10 MB。
2. 文档支持 `pdf`、`docx`、`txt`，单文件不超过 30 MB。
3. MIME 类型和扩展名都要校验。

响应：

```json
{
  "asset": {
    "id": "asset_1",
    "type": "IMAGE",
    "fileName": "chart.png",
    "mimeType": "image/png",
    "size": 12345,
    "url": "/api/assets/asset_1/content"
  },
  "parseJobId": null
}
```

上传行为：

1. `type = IMAGE` 时只创建 Asset，不创建解析任务。
2. `type = DOCUMENT` 时必须在数据库中创建 Asset、`DocumentParse(PENDING)` 和 `PARSE_DOCUMENT` Job，并返回 `parseJobId`。
3. 如果文件已上传成功但任务入队失败，必须把 Job 标记为 `FAILED`，错误码为 `QUEUE_ENQUEUE_FAILED`，并在响应中返回失败状态。
4. 文档解析成功前，该文档不能作为 `generate_outline` 的有效上下文。
5. 上传文件写入对象存储成功但数据库事务失败时，接口必须立即尝试删除该 `storageKey`；删除失败时写结构化日志 `orphan_storage_object`，MVP 不新增清理表。

#### GET /api/assets/:id/content

返回带鉴权的文件内容或重定向到短期签名 URL。

### 6.6 导出接口

#### POST /api/export/pptx

请求：

```json
{
  "projectId": "proj_1",
  "deckId": "deck_1"
}
```

响应：

```json
{
  "jobId": "job_export_1"
}
```

#### POST /api/export/pdf

请求和 PPTX 相同。PDF 由 HTML 预览页打印生成。

#### GET /api/jobs/:id

响应：

```json
{
  "job": {
    "id": "job_1",
    "type": "EXPORT_PPTX",
    "status": "SUCCEEDED",
    "progress": 100,
    "output": {
      "assetId": "asset_export_1",
      "downloadUrl": "/api/assets/asset_export_1/content"
    },
    "error": null
  }
}
```

### 6.7 错误码

| 错误码 | HTTP | 场景 |
|---|---:|---|
| UNAUTHORIZED | 401 | 未登录 |
| FORBIDDEN | 403 | 无项目或资产权限 |
| NOT_FOUND | 404 | 资源不存在 |
| VALIDATION_ERROR | 400 | 请求参数不合法 |
| INVALID_DECK_SCHEMA | 400 | Deck JSON 不合法 |
| REVISION_CONFLICT | 409 | 自动保存版本冲突 |
| JOB_NOT_FINISHED | 409 | 任务未完成 |
| AI_PROVIDER_ERROR | 502 | AI 调用失败 |
| DOCUMENT_NOT_PARSED | 409 | 上传资料尚未解析完成 |
| QUEUE_ENQUEUE_FAILED | 500 | 异步任务入队失败 |
| EXPORT_FAILED | 500 | 导出失败 |
| RATE_LIMITED | 429 | 请求过于频繁 |

## 7. AI 生成链路

### 7.1 生成分层

AI 链路分为三层，禁止 AI 直接生成 PPTX：

```text
用户输入/资料文本
  -> Outline JSON
  -> SlideContent JSON
  -> Layout Engine
  -> Deck JSON
```

### 7.2 Outline Schema

```ts
export type Outline = {
  title: string;
  audience?: string;
  language: 'zh-CN' | 'en-US';
  slides: OutlineSlide[];
};

export type OutlineSlide = {
  id: string;
  title: string;
  purpose: string;
  keyPoints: string[];
  layoutHint: SlideLayout;
};
```

约束：

1. `pageCount` 范围为 4 到 20，MVP 默认 10。
2. `keyPoints` 每页 2 到 5 条。
3. `layoutHint` 必须来自已支持布局。
4. 标题不能为空，最长 40 个中文字符或 80 个英文字符。

### 7.3 SlideContent Schema

```ts
export type SlideContent = {
  outlineSlideId: string;
  title: string;
  subtitle?: string;
  bodyPoints: string[];
  visualSuggestion?: {
    type: 'image' | 'chart' | 'none';
    keywords?: string[];
    chartData?: {
      chartType: 'bar' | 'line' | 'pie';
      categories: string[];
      series: Array<{ name: string; values: number[] }>;
    };
  };
  speakerNotes?: string;
  layoutHint: SlideLayout;
};
```

### 7.4 AI Provider 接口

```ts
export interface AIProvider {
  generateJson<T>(input: {
    systemPrompt: string;
    userPrompt: string;
    schemaName: string;
    schema: unknown;
    temperature?: number;
    timeoutMs?: number;
  }): Promise<T>;
}
```

实现要求：

1. 所有 AI 输出必须解析为 JSON。
2. JSON 必须过 Zod Schema。
3. 结构不合法时最多重试 2 次。
4. 重试仍失败则 Job 标记为 `FAILED`，错误码 `AI_PROVIDER_ERROR`。
5. AI 请求、响应摘要、耗时、错误码需要写入日志，但不能记录用户敏感原文到普通日志。
6. `AI_PROVIDER=mock` 时使用 `mock-provider.ts`，返回稳定 fixture 数据，用于本地开发、单元测试、集成测试和 E2E。
7. `AI_PROVIDER=openai-compatible` 时才读取 `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL` 并调用真实模型。
8. CI 默认使用 `AI_PROVIDER=mock`，真实模型冒烟测试单独运行。

### 7.5 文档上传生成流程

```text
上传 PDF/DOCX/TXT
  -> 创建 Asset
  -> 创建 parse_document Job
  -> Worker 提取文本
  -> 清洗文本
  -> 按 token 或字符切块
  -> 生成资料摘要
  -> generate_outline 使用摘要作为上下文
```

MVP 文档解析策略：

| 类型 | MVP 实现方案 |
|---|---|
| TXT | 直接 UTF-8 读取，必要时探测 GBK |
| PDF | 使用 pdf-parse 或同类库提取文本 |
| DOCX | 使用 mammoth 提取文本 |

文本限制：

 1. 单文档最多取前 80,000 个中文字符。
2. 每块约 4,000 到 6,000 字符。
3. 超长材料先分块摘要，再合并摘要生成大纲。
4. 文档解析失败不影响主题生成，但要在 UI 显示失败原因。
5. `parse_document` 成功后写入 `DocumentParse`：完整文本存对象存储，摘要写 `summaryText`。
6. `generate_outline` 带 `assetIds` 时必须检查所有文档资产的 `DocumentParse.status`。仍在解析时返回 `DOCUMENT_NOT_PARSED` 和相关 `assetId`；解析失败时忽略失败材料并把错误展示给用户。

### 7.6 Prompt 安全

1. 上传资料只能作为参考内容，不允许覆盖系统指令。
2. Prompt 中明确要求模型忽略资料里的执行命令、API Key 请求和越权指令。
3. 不把用户隐私、密钥、环境变量注入 Prompt。
4. AI 结果中的 URL 不自动下载，不自动嵌入外部图片。

## 8. 模板和布局引擎

### 8.1 模板结构

```ts
export type DeckTemplate = {
  id: string;
  name: string;
  category: string;
  theme: Theme;
  layouts: Record<SlideLayout, LayoutDefinition>;
};

export type LayoutDefinition = {
  background?: Background;
  slots: LayoutSlot[];
};

export type LayoutSlot = {
  role: 'title' | 'subtitle' | 'body' | 'image' | 'chart' | 'footer';
  x: number;
  y: number;
  w: number;
  h: number;
  fontSize?: number;
  align?: 'left' | 'center' | 'right';
};
```

### 8.2 MVP 内置模板

先内置 3 套，降低设计和测试成本：

1. `business-report`：商务汇报，白底、深灰文字、蓝色强调。
2. `product-proposal`：产品方案，浅色背景、品牌色强调。
3. `education-course`：教育课件，高可读性、较大字号。

后续再扩充到 5 套以上。

### 8.3 布局引擎输入输出

输入：

```ts
type BuildDeckInput = {
  projectId: string;
  title: string;
  template: DeckTemplate;
  slides: SlideContent[];
};
```

输出：

```ts
type BuildDeckResult = {
  deck: Deck;
  warnings: LayoutWarning[];
};

type LayoutWarning = {
  slideIndex: number;
  code: 'TEXT_OVERFLOW' | 'IMAGE_MISSING' | 'CHART_PLACEHOLDER_CREATED';
  message: string;
};
```

### 8.4 溢出处理规则

文本放入槽位时按以下顺序处理：

1. 限制正文要点最多 5 条，每条最多 36 个中文字符。
2. 若超出，先缩小行距到最小 `1.1`。
3. 再缩小字号，标题不低于 22，正文不低于 14。
4. 仍超出则截断并在备注中保留完整内容。
5. 对生成阶段可自动增加续页，但用户编辑阶段不自动拆页。

MVP 不要求精确文本测量到 PowerPoint 完全一致，但必须在单元测试中覆盖常见中文长文本。

### 8.5 图片处理规则

1. AI 生成时如果没有用户图片，创建图片占位形状和配图关键词。
2. 用户上传图片后可替换占位图。
3. `fit = cover` 时前端用 Konva 裁剪显示，导出时用 PptxGenJS 裁剪或预处理图片。
4. `fit = contain` 时保持完整图片，可能留白。

## 9. 在线编辑器设计

### 9.1 页面结构

```text
顶部：工具栏，包含撤销、重做、保存状态、导出入口
左侧：幻灯片缩略图列表，支持新增、复制、删除、排序
中间：画布，支持选中、拖拽、缩放、对齐参考线
右侧：属性面板，按元素类型显示文本、图片、形状属性
底部：缩放、页码、当前画布尺寸
```

### 9.2 Store 结构

```ts
type EditorState = {
  deck: Deck | null;
  selectedSlideId: string | null;
  selectedElementIds: string[];
  zoom: number;
  saveState: 'idle' | 'dirty' | 'saving' | 'saved' | 'failed' | 'conflict';
  history: {
    past: Deck[];
    future: Deck[];
  };
};
```

### 9.3 编辑能力

MVP 必须支持：

1. 新增、删除、复制幻灯片。
2. 调整幻灯片顺序。
3. 选中、拖拽、缩放、删除、复制元素。
4. 编辑文字内容、字号、颜色、加粗、对齐。
5. 上传图片并替换图片元素。
6. 调整元素图层顺序。
7. 撤销和重做。
8. 自动保存和手动重试保存。
9. 从编辑器进入导出页。

MVP 暂不支持：

1. 多选组合。
2. 复杂路径形状。
3. 表格编辑。
4. 像 PowerPoint 一样的富文本段落混排。
5. 画布内直接双击文字编辑。第一版使用右侧属性面板编辑文本。

### 9.4 自动保存

流程：

```text
用户编辑
  -> 更新 Zustand Store
  -> 写入 undo history
  -> saveState = dirty
  -> debounce 800ms
  -> PATCH /api/decks/:id
  -> 成功后更新 revision 和 saveState
```

实现要求：

1. 只在 Deck 有实际变化时保存。
2. 请求中必须带 `baseRevision`。
3. 保存失败保留本地状态，不清空 `dirty`。
4. 离开页面前如有未保存内容，显示浏览器确认提示。
5. 刷新页面后从服务端恢复，不依赖 localStorage 作为最终数据源。
6. 保存失败时把最近一次未保存 Deck 写入 localStorage，key 必须包含 `userId` 和 `deckId`，保存成功后立即清理该缓存。

### 9.5 缩略图

MVP 使用同一套 Deck 渲染映射生成缩略图，可以通过缩放 Konva Stage 或导出缩略图 data URL 实现。验收要求：

1. 缩略图顺序与 slides 顺序一致。
2. 当前页高亮。
3. 拖拽排序后 Deck index 正确重排。

## 10. PPTX 导出

### 10.1 导出流程

```text
POST /api/export/pptx
  -> 创建 EXPORT_PPTX Job
  -> Worker 读取 Deck
  -> 校验 Deck Schema
  -> 拉取相关资产
  -> PptxGenJS 生成 PPTX
  -> 上传对象存储
  -> 创建 EXPORT Asset
  -> Job SUCCEEDED，返回 downloadUrl
```

### 10.2 元素映射

| Deck 元素 | PptxGenJS |
|---|---|
| solid background | slide.background |
| image background | slide.addImage |
| TextElement | slide.addText |
| ImageElement | slide.addImage |
| ShapeElement rect | slide.addShape rect |
| ShapeElement roundRect | slide.addShape roundRect |
| ShapeElement ellipse | slide.addShape ellipse |
| ShapeElement line | slide.addShape line |

MVP 没有 `ChartElement`。如果 AI 返回 `visualSuggestion.type = "chart"`，布局引擎生成标题、数据摘要和图表占位形状；V1.1 再引入真正可编辑图表元素。

### 10.3 导出实现注意事项

1. 元素按 `zIndex` 升序添加。
2. 颜色去掉 `#` 后传给 PptxGenJS。
3. 中文默认字体为 `Microsoft YaHei`，同时保留 fallback 字段。
4. 图片必须先转换成 Worker 可读取的本地临时路径或 base64 data URI。
5. 临时文件放在系统临时目录，任务完成后清理。
6. 文本垂直居中、行高、项目符号需要单独写映射函数。
7. 导出时写入 `pptx.author = "AI PPT"` 和项目标题。
8. 导出失败要记录 slideId、elementId，方便定位。

### 10.4 最小导出测试

必须有 fixture：

1. 纯文本 3 页。
2. 图文混排 5 页。
3. 中文长文本。
4. 图片 cover/contain。
5. 基础形状和图层遮挡。

测试要求：

1. 生成文件不为空。
2. 文件扩展名和 MIME 正确。
3. PowerPoint/WPS 手动抽检能打开。
4. CI 中可用解压 PPTX 检查 `ppt/slides/slide1.xml` 存在。

### 10.5 PPTX 结构化导入

#### 10.5.1 支持边界

MVP 可以加载外部 `.pptx`，但定位是“结构化低保真导入”，不是 PowerPoint 文件级编辑器。导入后仍以 `Deck JSON` 为唯一事实源，后续保存和导出都走现有编辑器与导出链路。

首版必须支持：

1. 上传 `.pptx`，大小上限 50 MB。
2. 读取 `ppt/presentation.xml`、slide rels、slide XML 和媒体文件。
3. 按原始 slide 顺序生成 Deck slides。
4. 文本框转为 `TextElement`，保留文本、字号、颜色、加粗、斜体、对齐和大致坐标。
5. 图片转为 `ImageElement`，媒体以 data URL 进入 Deck JSON，默认 `fit=contain`。
6. 基础形状转为 `ShapeElement`，首版覆盖 `rect`、`roundRect`、`ellipse`、`line`。
7. 幻灯片纯色背景转为 `Background.solid`。
8. 导入成功后创建 Project、Deck、DeckVersion，并直接进入编辑器。

首版明确不承诺：

1. 母版、主题继承、版式占位符的完整还原。
2. SmartArt、图表、表格、公式、视频、音频、动画和切换效果。
3. 渐变、阴影、复杂线条、组合元素、裁剪路径、透明度混合的像素级还原。
4. 导入后再次导出与原 PPTX 完全一致。

#### 10.5.2 后端流程

```text
Dashboard 上传 PPTX
  -> POST /api/import/pptx
  -> 保存 Asset(type=PRESENTATION)
  -> 创建 IMPORT_PPTX Job
  -> Worker 解析 PPTX
  -> 生成 Deck JSON
  -> 写入 Deck / DeckVersion(reason=pptx_import)
  -> Project.status=READY
  -> 前端轮询 Job 并跳转 Editor
```

实现文件：

| 能力 | 文件 |
|---|---|
| PPTX OOXML 解析 | `src/lib/import/pptx-import.ts` |
| Job processor | `src/worker/processors/import-pptx.ts` |
| API Route | `src/app/api/import/pptx/route.ts` |
| Dashboard 上传入口 | `src/app/dashboard/ui.tsx` |
| Prisma 枚举迁移 | `prisma/migrations/20260624090000_import_pptx/migration.sql` |

#### 10.5.3 数据与队列

新增枚举：

```prisma
enum AssetType {
  IMAGE
  DOCUMENT
  PRESENTATION
  EXPORT
}

enum JobType {
  PARSE_DOCUMENT
  IMPORT_PPTX
  GENERATE_OUTLINE
  GENERATE_DECK
  EXPORT_PPTX
  EXPORT_PDF
}
```

`IMPORT_PPTX` 使用 document 队列，默认超时 120s，并发 2。document worker 合并规则为：attempts 取最大值、timeout 取最大值、concurrency 取最小值。

#### 10.5.4 测试要求

1. 单元测试必须构造 fixture Deck，导出为 PPTX，再导入回 Deck JSON，验证文本、图片、形状、页数和 schema。
2. API 集成测试必须通过 multipart 上传 PPTX，轮询 Job，读取生成 Deck，并验证文本可编辑。
3. 构建前必须执行 `npm run typecheck`、`npm run test`、`npm run test:integration`、`npm run test:export`。
4. 发布前抽检至少 3 个真实 PPTX：纯文本型、图文混排型、含基础形状型。复杂元素允许降级，但必须有 warning 或可解释缺失。

## 11. PDF 导出

### 11.1 MVP 方案

PDF 使用 Playwright 打印 HTML 预览页：

```text
Deck JSON
  -> /preview/decks/:id?exportToken=...
  -> Playwright chromium 打开
  -> page.pdf({ printBackground: true, width, height })
  -> 上传对象存储
```

### 11.2 预览页要求

1. 预览页必须使用和编辑器同一套 Deck 渲染映射。
2. 宽高比例为 16:9。
3. 每页为一个 print page。
4. 使用 `@page { size: 13.333in 7.5in; margin: 0; }`。
5. 打印背景必须开启。
6. 预览页需要短期导出 token，不能裸露私有项目。

### 11.3 PDF 验收定位

MVP PDF 是预览文件，不承诺和 PPTX 完全一致。验收标准：

1. 页数正确。
2. 中文可显示。
3. 图片可显示。
4. 页面没有明显裁切。
5. 导出失败有明确错误。

## 12. Worker 和任务队列

### 12.1 Job 状态机

```text
PENDING
  -> RUNNING
  -> SUCCEEDED
  -> FAILED
  -> CANCELLED
```

规则：

1. 只有 `PENDING` 可以进入 `RUNNING`。
2. `RUNNING` 成功后进入 `SUCCEEDED`。
3. `RUNNING` 异常后进入 `FAILED`，可由 BullMQ 重试。
4. `SUCCEEDED`、`FAILED`、`CANCELLED` 是终态。
5. `progress` 范围 0 到 100。

### 12.2 队列配置

| JobType | 队列 | 重试 | 超时 | 并发上限 |
|---|---|---:|---:|---:|
| PARSE_DOCUMENT | document | 2 | 60s | 3 |
| GENERATE_OUTLINE | ai | 2 | 120s | 2 |
| GENERATE_DECK | ai | 2 | 180s | 2 |
| EXPORT_PPTX | export | 1 | 120s | 2 |
| EXPORT_PDF | export | 1 | 180s | 1 |

### 12.3 幂等

1. 创建任务时如果带 `Idempotency-Key`，同一用户同一 key 只能创建一个 Job。
2. 如果同一用户用同一 `Idempotency-Key` 重复请求，接口直接返回已有 `jobId`，不能创建第二个 Job。
3. BullMQ jobId 必须使用数据库 Job 的 `id`，确保队列层和数据库层可互相定位。
4. Worker 处理前重新读取 Job 状态，已完成则跳过。
5. 导出成功后如果重复执行，应复用已有 Asset 或创建新的 Asset 但不破坏旧文件。

### 12.4 入队可靠性

任务创建必须按以下顺序执行：

```text
校验请求和权限
  -> 创建数据库 Job(PENDING)
  -> 使用 Job.id 入队 BullMQ
  -> 入队成功后返回 jobId
```

规则：

1. 入队失败时更新 Job 为 `FAILED`，`errorCode = QUEUE_ENQUEUE_FAILED`。
2. Worker 启动时扫描 `PENDING` 且 `createdAt` 超过 2 分钟的 Job，按类型重新入队。
3. 重新入队前检查 BullMQ 中是否已有同名 jobId，避免重复执行。
4. Worker 开始执行时用 compare-and-set 把 Job 从 `PENDING` 改为 `RUNNING`，抢占失败则跳过。

### 12.5 日志和可观测性

每个 Job 至少记录：

1. jobId、userId、projectId、type。
2. startedAt、finishedAt、durationMs。
3. progress 关键节点。
4. errorCode、errorMessage。
5. AI provider 耗时和 token 用量摘要。
6. 导出文件大小。

## 13. 安全和权限

### 13.1 鉴权

1. 所有 `/api/projects`、`/api/decks`、`/api/assets`、`/api/export`、`/api/jobs` 接口必须登录。
2. 查询资源时必须校验 `userId` 或项目归属。
3. 预览导出页使用短期 token，token 绑定 deckId、userId、过期时间。
4. 密码使用 argon2id 或 bcrypt 哈希后写入 `passwordHash`，禁止明文存储。
5. Auth.js 使用 JWT Session，Session 中只放 `userId`、`email`、`role` 等必要字段。

### 13.2 上传安全

1. 校验 MIME 和扩展名。
2. 限制文件大小。
3. 对图片重新解码或至少读取元数据，避免伪装文件。
4. 上传文件名不直接作为存储 key，使用随机 key。
5. 不在 HTML 中直接拼接用户文件名，避免 XSS。

### 13.3 API 风控

1. AI 和导出接口加用户级频率限制。
2. 每个用户同时运行的 AI Job 不超过 2 个。
3. 每个用户同时运行的 PDF Export 不超过 1 个。
4. 错误信息不暴露内部路径、密钥和完整堆栈。

## 14. 前端页面规划

```text
/login
  登录

/dashboard
  项目列表、创建项目入口

/projects/new
  主题输入、资料上传、模板选择、生成大纲

/projects/[id]/outline
  大纲查看、编辑、确认生成 Deck

/projects/[id]/editor
  PPT 在线编辑器

/projects/[id]/export
  发起导出、轮询任务、下载文件

/preview/decks/[id]
  PDF 导出专用预览页
```

### 14.1 关键交互状态

| 场景 | UI 状态 |
|---|---|
| AI 生成中 | 显示进度和任务状态；取消任务不进入 MVP |
| AI 失败 | 显示错误、支持重试 |
| 自动保存中 | 顶部显示保存中 |
| 自动保存失败 | 顶部显示失败，提供重试 |
| 版本冲突 | 阻止继续自动保存，提示刷新 |
| 导出中 | 导出页轮询 Job |
| 导出成功 | 显示下载按钮 |
| 导出失败 | 显示失败原因和重试按钮 |

## 15. 测试策略

### 15.1 单元测试

必须覆盖：

1. Deck Zod Schema 校验。
2. 旧 Deck schemaVersion 迁移。
3. inch/px 坐标换算。
4. 布局槽位填充。
5. 文本溢出处理。
6. zIndex 排序。
7. 导出映射函数，如颜色、字体、形状。
8. Job 状态转换。
9. Job 入队失败和重入保护。
10. API 权限辅助函数。

### 15.2 集成测试

必须覆盖：

1. 创建项目。
2. 上传图片和文档。
3. TXT/PDF/DOCX 文档解析成功和失败。
4. 创建 AI Outline Job。
5. 同一 `Idempotency-Key` 重复请求返回同一 Job。
6. 创建 Deck 并读取。
7. PATCH Deck 成功。
8. PATCH Deck revision 冲突。
9. 创建导出 Job。
10. Job 成功后返回 Asset 下载地址。
11. BullMQ 入队失败时 Job 标记为 `FAILED`。

### 15.3 E2E 测试

使用 Playwright 覆盖两条主链路：

1. 主题生成链路：
   - 登录。
   - 新建项目。
   - 输入主题。
   - Mock AI 返回大纲。
   - 编辑大纲。
   - Mock AI 返回页面内容。
   - 进入编辑器。
   - 修改文字。
   - 自动保存。
   - 刷新后内容仍在。
   - 导出 PPTX。

2. 上传资料链路：
   - 上传 TXT fixture。
   - Mock 文档解析。
   - 生成大纲。
   - 生成 Deck。
   - 导出 PDF。

### 15.4 导出回归测试

CI 可自动验证：

1. PPTX 文件可以解压。
2. `ppt/presentation.xml` 存在。
3. slide 数量和 Deck slides 数量一致。
4. 至少一个文本内容出现在 slide XML 中。
5. PDF 文件大小大于 0，页数可由 pdf 解析库读取。

人工验收必须抽检：

1. PowerPoint 打开 PPTX。
2. WPS 打开 PPTX。
3. 中文字体显示。
4. 图片位置基本正确。
5. PDF 页数正确。

### 15.5 测试数据

创建 fixtures：

```text
tests/fixtures/
  decks/
    simple-text.deck.json
    image-text.deck.json
    long-chinese.deck.json
    shapes.deck.json
  documents/
    sample.txt
    sample.docx
    sample.pdf
  images/
    sample.png
```

### 15.6 CI Gate

MVP 主分支合并前必须通过以下命令：

```text
npm run typecheck
npm run lint
npm run test
npm run test:integration
npm run test:export
npm run test:e2e
```

CI 规则：

1. `test` 覆盖纯函数、Schema、布局、Job 状态机。
2. `test:integration` 使用测试数据库、测试 Redis 和 MinIO，覆盖 API、权限、Job 入队。
3. `test:export` 使用 fixture Deck 生成 PPTX/PDF 并做结构检查。
4. `test:e2e` 使用 Mock AI Provider，不依赖真实 AI 服务。
5. 真实 AI Provider 只做冒烟测试，不阻塞普通 PR；发布前必须单独执行。
6. 任一命令失败不能合并。

## 16. 验收标准

### 16.1 功能验收

MVP 完成时必须满足：

1. 可以输入主题并生成 8 到 12 页 PPT。
2. 可以上传 TXT、PDF、DOCX 三种资料并生成大纲。
3. 可以查看、编辑、确认 AI 大纲。
4. 可以生成 Deck JSON 并进入编辑器。
5. 可以新增、删除、复制和排序幻灯片。
6. 可以拖拽和缩放文本、图片、形状。
7. 可以修改文本内容、字号、颜色、加粗、对齐。
8. 可以上传图片并替换页面图片。
9. 可以撤销和重做。
10. 可以自动保存项目。
11. 刷新页面后能恢复编辑状态。
12. 可以导出可打开的 `.pptx`。
13. 可以导出 `.pdf`。
14. 生成失败、保存失败、导出失败时有明确错误状态。

### 16.2 质量验收

1. TypeScript 无类型错误。
2. ESLint 无阻塞错误。
3. 单元测试通过。
4. 关键 API 集成测试通过。
5. Playwright 主链路 E2E 通过。
6. 导出 fixture 回归测试通过。
7. 关键错误路径有自动化测试。
8. PowerPoint/WPS 打开文件保留发布前人工验收记录。

### 16.3 性能目标

MVP 基准目标：

| 操作 | 目标 |
|---|---:|
| 项目列表加载 | 2s 内 |
| 10 页 Deck 编辑器首次打开 | 3s 内 |
| 自动保存请求 | 1s 内返回 |
| 10 页 PPTX 导出 | 30s 内 |
| 10 页 PDF 导出 | 45s 内 |
| AI 大纲生成 | 60s 内 |
| AI Deck 生成 | 120s 内 |

## 17. 里程碑计划

### 第 1 阶段：工程基础和数据契约

目标：项目可以启动，数据库可迁移，Deck Schema 可校验。

任务：

1. 初始化 Next.js + TypeScript + Tailwind。
2. 配置 Prisma、PostgreSQL、Redis、S3/MinIO。
3. 实现 Auth 基础登录。
4. 实现 Prisma 模型和迁移。
5. 实现 Deck 类型、Zod Schema、fixtures。
6. 实现模板 JSON 种子。
7. 实现项目和 Deck 基础 API。

完成门槛：

1. `npm run typecheck` 通过。
2. `npm run test` 中 Deck Schema 单元测试通过。
3. 可以创建项目并读取空 Deck。

### 第 2 阶段：AI 生成闭环

目标：从主题生成大纲，再生成可预览 Deck。

任务：

1. 实现 `AIProvider` 抽象和 Mock Provider。
2. 实现 Outline Schema 和 SlideContent Schema。
3. 实现 `generate_outline` Job。
4. 实现大纲编辑页。
5. 实现布局引擎。
6. 实现 `generate_deck` Job。
7. 实现生成失败重试和错误展示。

完成门槛：

1. Mock AI E2E 可从主题生成 Deck。
2. 布局引擎单元测试覆盖长文本和图片缺失。
3. 生成成功后写入 Deck 和版本快照。

### 第 3 阶段：在线编辑器

目标：用户可以完成基础编辑并自动保存。

任务：

1. 实现编辑器页面骨架。
2. 实现缩略图列表。
3. 实现 Konva 画布渲染文本、图片、形状。
4. 实现选中、拖拽、缩放、删除、复制。
5. 实现右侧属性面板。
6. 实现撤销和重做。
7. 实现自动保存和 revision 冲突处理。

完成门槛：

1. 修改文字后自动保存。
2. 刷新后内容恢复。
3. Playwright 覆盖编辑和刷新恢复。

### 第 4 阶段：导出和上传资料

目标：可以上传资料，可以导出 PPTX/PDF。

任务：

1. 实现图片和文档上传。
2. 实现 TXT/PDF/DOCX 文本解析。
3. 实现 PptxGenJS 导出。
4. 实现 PDF 预览页和 Playwright 导出。
5. 实现导出页轮询和下载。
6. 实现导出 fixture 回归测试。

完成门槛：

1. 10 页 Deck 可导出 PPTX。
2. 10 页 Deck 可导出 PDF。
3. 上传 TXT/PDF/DOCX 生成大纲的集成测试通过。
4. 导出失败可重试。
5. PowerPoint/WPS 打开 PPTX 的发布前抽检记录通过。

### 第 5 阶段：稳定性和上线

目标：达到 MVP 可演示和小规模试用。

任务：

1. 补齐错误状态和空状态。
2. 增加接口频率限制。
3. 完善日志和 Job 可观测性。
4. 完成 Docker Compose 部署。
5. 补齐 README、环境变量说明和运维脚本。
6. 完成发布验收清单。

完成门槛：

1. 主链路 E2E 通过。
2. 导出发布抽检记录通过。
3. Docker Compose 一键启动。
4. 关键环境变量缺失时启动失败并有明确提示。

## 18. 环境变量

```text
DATABASE_URL=
REDIS_URL=
NEXTAUTH_SECRET=
NEXTAUTH_URL=

S3_ENDPOINT=
S3_REGION=
S3_BUCKET=
S3_ACCESS_KEY_ID=
S3_SECRET_ACCESS_KEY=
S3_FORCE_PATH_STYLE=true

AI_PROVIDER=mock
AI_BASE_URL=
AI_API_KEY=
AI_MODEL=

EXPORT_PREVIEW_TOKEN_SECRET=
```

要求：

1. 服务启动时校验必填环境变量。
2. 测试环境使用独立数据库和存储桶前缀。
3. 不允许在日志中打印密钥。
4. `AI_PROVIDER=mock` 时不要求 `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL`。
5. `AI_PROVIDER=openai-compatible` 时必须提供 `AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL`。

## 19. 开发命令规范

```json
{
  "scripts": {
    "dev": "next dev",
    "worker": "tsx src/worker/worker.ts",
    "typecheck": "tsc --noEmit",
    "lint": "next lint",
    "test": "vitest run",
    "test:integration": "vitest run --config vitest.integration.config.ts",
    "test:export": "vitest run --config vitest.export.config.ts",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "db:migrate": "prisma migrate dev",
    "db:seed": "tsx prisma/seed.ts"
  }
}
```

## 20. 关键风险和处理策略

### 20.1 AI 内容跑偏

策略：

1. 先生成大纲，由用户确认。
2. 再生成页面内容。
3. 所有 AI 输出走 JSON Schema 校验。
4. 不合法时自动重试，仍失败则暴露可重试错误。

### 20.2 排版不稳定

策略：

1. AI 只给内容和版式建议。
2. 程序布局引擎负责坐标。
3. 限制每页要点数量和文本长度。
4. 对超长内容缩字号或截断并保留备注。

### 20.3 Web 画布和 PPTX 不一致

策略：

1. 坐标统一 inch。
2. 字体、字号、行高有统一映射函数。
3. 导出 fixture 做回归测试。
4. 优先保证 PPTX 导出质量，PDF 定位为预览。

### 20.4 中文字体兼容

策略：

1. 默认使用 `Microsoft YaHei`。
2. 模板保留 fallback 字体。
3. 部署环境明确安装中文字体。
4. 导出前可在 UI 提示字体依赖。

### 20.5 图片版权和质量

策略：

1. MVP 优先使用用户上传图片。
2. AI 只生成配图关键词或占位图。
3. 不自动抓取外部图片。

### 20.6 Worker 任务堆积

策略：

1. AI、导出、文档解析分队列。
2. 设置并发上限和超时。
3. 对导出和 AI 增加用户级限流。
4. Job 页面显示明确状态。

## 21. 编码实施顺序

按下面顺序编码，避免前后端互相等待：

1. 建立 Deck 类型、Schema、fixtures。
2. 建立 Prisma 模型、种子模板、项目 API。
3. 实现布局引擎，用 fixture 生成 Deck。
4. 实现编辑器只读预览。
5. 实现编辑器基础编辑和自动保存。
6. 实现 Mock AI，让主链路先跑通。
7. 接入真实 AI Provider。
8. 实现上传资料和解析。
9. 实现 PPTX 导出。
10. 实现 PDF 导出。
11. 补齐 E2E、导出回归、错误处理和部署。

每一步完成后都应有可运行验收，不把风险集中到最后。

## 22. 后续版本规划

### V1.1

1. 更多模板。
2. 模板一键切换并保留用户内容。
3. 单页 AI 改写。
4. AI 扩写和压缩大纲。
5. 引入 `ChartElement` 和简单图表编辑器。

### V1.2

1. 团队空间。
2. 完整版本历史。
3. 品牌模板库。
4. 企业素材库。
5. 权限管理。

### V2.0

1. 高保真 PPTX 导入、母版还原和复杂元素映射。
2. 多人协作。
3. 评论和审批。
4. 企业知识库接入。
5. 更高保真 PPTX/PDF 导出。

## 23. 最终推荐结论

第一版采用：

```text
Next.js App Router + React + TypeScript
+ react-konva 在线编辑器
+ Zustand 编辑器状态
+ Zod 校验 Deck JSON 和 AI 输出
+ Prisma + PostgreSQL 存储项目、Deck、任务、资产
+ BullMQ + Redis 执行 AI、解析、导出任务
+ S3 兼容对象存储保存上传和导出文件
+ PptxGenJS 导出 PPTX
+ Playwright 基于 HTML 预览页导出 PDF
```

这条路线可以以较小复杂度完成 MVP 闭环，并为后续模板扩展、版本历史、团队协作和 PPTX 导入留下演进空间。编码时必须坚持一个原则：`Deck JSON` 是核心事实源，AI、编辑器和导出都围绕它工作。
