# AI PPT MVP 项目使用手册

## 1. 项目概览

AI PPT MVP 用于把「主题或上传资料」生成可编辑的演示文稿，并支持导出 PPTX/PDF。当前主流程为：

```text
注册/登录 -> 新建项目 -> 输入主题/上传资料 -> 生成并确认大纲 -> 生成 Deck -> 在线编辑 -> 自动保存 -> 导出 PPTX/PDF
```

系统由 Next.js Web 应用、Postgres、Redis、MinIO、BullMQ Worker 和 AI Provider 组成。默认本地模式使用 `AI_PROVIDER=mock`，无需真实 AI 密钥即可完成全流程演示和测试。

## 2. 本地启动

### 2.1 环境要求

- Node.js 18+
- Docker Desktop 或兼容 Docker Runtime
- PowerPoint/WPS：用于人工验收导出的 PPTX

### 2.2 准备环境变量

复制环境变量模板：

```bash
cp .env.example .env
```

本地 Docker 默认值：

```text
DATABASE_URL=postgresql://ppt:ppt@localhost:55432/ppt_pro
REDIS_URL=redis://localhost:46379
NEXTAUTH_URL=http://localhost:3000
INTERNAL_APP_URL=http://localhost:3000
RUNTIME_STORE=prisma
JOB_EXECUTION_MODE=queue
AI_PROVIDER=mock
```

校验环境变量：

```bash
npm run env:check
```

使用真实 AI 时改为：

```text
AI_PROVIDER=openai-compatible
AI_BASE_URL=<OpenAI-compatible endpoint>
AI_API_KEY=<API key>
AI_MODEL=<model name>
```

`AI_PROVIDER=openai-compatible` 时，`AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL` 必填。

### 2.3 Docker 一键启动完整栈

```bash
docker compose up -d --build
```

启动后访问：

- Web 应用：http://localhost:3000
- 健康检查：http://localhost:3000/api/health
- MinIO Console：http://localhost:59001

默认服务端口：

| 服务 | 地址 |
|---|---|
| Next.js App | `http://localhost:3000` |
| Postgres | `localhost:55432` |
| Redis | `localhost:46379` |
| MinIO S3 API | `http://localhost:59000` |
| MinIO Console | `http://localhost:59001` |

### 2.4 源码开发启动

只启动共享基础设施：

```bash
docker compose up -d postgres redis minio minio-create-bucket
```

安装依赖并初始化数据库：

```bash
npm install
npm run db:generate
npm run db:migrate
npm run db:seed
```

分别启动 Web 与 Worker：

```bash
npm run dev
npm run worker
```

## 3. 用户操作流程

### 3.1 注册与登录

1. 打开 `http://localhost:3000`，点击「进入项目列表」。
2. 未登录会进入登录页。
3. 切换到「注册」，填写邮箱、姓名和密码。
4. 密码要求：8-128 位，至少包含 1 个字母和 1 个数字。
5. 注册成功后系统会自动登录并进入项目列表。

### 3.2 新建项目

1. 在「项目列表」点击「新建项目」。
2. 填写「项目标题」和「生成主题」。
3. 选择模板：
   - 商务汇报：`business-report`
   - 产品方案：`product-proposal`
   - 教育课件：`education-course`
4. 可选上传资料文件，支持：
   - TXT：`text/plain`
   - PDF：`application/pdf`
   - DOCX：`application/vnd.openxmlformats-officedocument.wordprocessingml.document`
5. 点击「生成大纲」。

资料上传限制：

| 类型 | 支持格式 | 大小限制 |
|---|---|---|
| 资料文件 | TXT/PDF/DOCX | 30 MB |
| 图片替换 | PNG/JPG/JPEG/WebP | 10 MB |

### 3.3 确认大纲

进入「确认大纲」页后，系统会轮询大纲生成任务。

可编辑内容：

- 整体标题
- 每页标题
- 每页要点，要点按换行拆分

确认后点击「生成 Deck」。生成成功后自动进入编辑器。

当前新建页默认生成 `10` 页，接口支持 `4-20` 页；语言默认为 `zh-CN`。

### 3.4 在线编辑

编辑器分为三列：

| 区域 | 用途 |
|---|---|
| 左侧页面栏 | 新增、复制、删除、上移、下移页面 |
| 中间画布 | 选择、拖动、缩放页面元素 |
| 右侧属性面板 | 编辑页面标题、元素位置尺寸、文本、样式、图片 |

支持的编辑能力：

- 页面：新增、复制、删除、排序
- 元素：选择、移动、缩放、复制、删除
- 文本：修改内容、字号、颜色、加粗、斜体、对齐
- 形状：矩形、圆角矩形、椭圆、线条、填充、描边、线宽
- 图片：替换图片、修改说明、选择填满或完整显示
- 历史：撤销、重做，最多保留 30 步
- 保存：编辑后自动保存，也可手动点击「保存」

保存说明：

- 自动保存会在编辑变更后约 1 秒触发。
- 保存成功后状态显示「已保存」并更新 revision。
- 如果出现版本冲突，页面会提示「当前页面不是最新版本，请刷新后重试」。
- 保存失败时，编辑器会尽力把失败草稿缓存到浏览器本地存储，用户可先不要关闭页面并点击「重试保存」。

### 3.5 导出 PPTX/PDF

导出入口：

- 编辑器顶部「导出 PPTX」
- 编辑器顶部「导出 PDF」
- 编辑器顶部「导出页」，进入独立导出页面后选择格式

导出行为：

1. 编辑器内导出会先尝试保存当前 Deck。
2. 系统创建导出任务并轮询任务状态。
3. 任务成功后浏览器自动下载文件。
4. 文件名格式通常为 `<标题>-r<revision>.pptx` 或 `<标题>-r<revision>.pdf`。

## 4. 系统限制与常见状态

### 4.1 频率限制

| 操作 | 限制 |
|---|---|
| AI 生成 | 每用户每分钟 10 次 |
| 上传 | 每用户每分钟 30 次 |
| 导出 | 每用户每分钟 20 次 |

### 4.2 并发限制

| 任务 | 限制 |
|---|---|
| AI 大纲/Deck 生成 | 每用户最多 2 个活跃任务 |
| PDF 导出 | 每用户最多 1 个活跃任务 |

### 4.3 项目状态

| 状态 | 含义 |
|---|---|
| `DRAFT` | 项目已创建，尚未生成 Deck |
| `GENERATING` | 正在生成大纲或 Deck |
| `READY` | Deck 已生成，可编辑和导出 |
| `EXPORTING` | 正在导出 |
| `FAILED` | 生成失败，需重试 |
| `ARCHIVED` | 已归档，不在项目列表展示 |

## 5. 测试与验收

### 5.1 自动化测试命令

常规质量门禁：

```bash
npm run env:check
npm run typecheck
npm run lint
npm run test
npm run test:integration
npm run test:export
npm run test:e2e
npm run build
```

Docker 基础设施可用时执行：

```bash
npm run test:infra
```

真实 AI 发布前冒烟：

```bash
npm run test:ai-smoke
```

Windows PowerShell 下先设置环境变量：

```powershell
$env:AI_PROVIDER='openai-compatible'
$env:AI_BASE_URL='<endpoint>'
$env:AI_API_KEY='<api-key>'
$env:AI_MODEL='<model>'
npm run test:ai-smoke
```

### 5.2 人工验收建议

每次发布前至少验证：

- 注册、登录、新建项目、项目列表回显正常。
- 使用主题生成大纲，修改大纲后生成 Deck。
- 上传 TXT/PDF/DOCX 后生成大纲，内容能参考上传资料。
- 编辑器可修改文本、移动元素、替换图片、撤销重做。
- 自动保存后刷新页面，编辑内容仍存在。
- PPTX 能用 PowerPoint 打开，无修复提示。
- 同一 PPTX 能用 WPS 打开，无修复提示。
- PDF 页数与 Deck 页面数一致，内容可读。
- 长中文标题和长要点不出现明显遮挡或溢出。
- 错误场景有可理解提示：错误文件类型、超大文件、AI 配置错误、导出失败。

发布验收记录可复制 `docs/release-acceptance-checklist.md` 后按日期归档。

## 6. 常见问题排查

| 问题 | 处理方式 |
|---|---|
| 环境变量校验失败 | 执行 `npm run env:check`，按缺失项补齐 `.env` |
| 页面提示请先登录 | 重新登录；首次使用先注册账号 |
| 上传资料失败 | 确认文件类型和大小符合限制 |
| 资料解析失败 | 换用可复制文本的 PDF/DOCX，或先转 TXT |
| AI 生成请求过于频繁 | 等待 1 分钟后重试 |
| AI 任务正在排队或运行 | 等当前用户已有生成任务完成后重试 |
| 导出请求过于频繁 | 等待 1 分钟后重试 |
| PDF 导出排队 | 等当前 PDF 导出任务完成后再导出 |
| 保存版本冲突 | 刷新页面加载最新 revision 后继续编辑 |
| Docker 应用不可用 | 查看 `docker compose ps` 和 app/worker 日志 |
| MinIO 文件不可用 | 确认 `minio-create-bucket` 执行成功，桶名为 `ai-ppt` |

## 7. 运维参考

健康检查：

```bash
curl http://localhost:3000/api/health
```

期望响应：

```json
{
  "status": "ok",
  "service": "ai-ppt-mvp"
}
```

查看 Docker 服务：

```bash
docker compose ps
```

查看应用日志：

```bash
docker logs ai-ppt-app
docker logs ai-ppt-worker
```

重新部署完整栈：

```bash
docker compose up -d --build
```

停止服务：

```bash
docker compose down
```

如需清空本地数据库、Redis 和 MinIO 数据，再执行：

```bash
docker compose down -v
```

该命令会删除本地卷数据，仅用于本地重置。
