# AI PPT MVP 发布验收清单

> 每次发布前复制本清单形成一份带日期的记录。自动化项必须附命令输出；人工项必须记录样本、执行人、时间和结论。

## 自动化验收

| 项目 | 命令 | 通过标准 | 当前结果 |
|---|---|---|---|
| 类型检查 | `npm run typecheck` | 无 TypeScript 错误 | 已通过，2026-06-24 |
| 环境变量校验 | `npm run env:check` | 必填环境变量明确校验；真实 AI 模式缺少 `AI_*` 时失败 | Docker app/worker 启动时已通过，2026-06-24 |
| Lint | `npm run lint` | 无阻断问题 | 已通过，2026-06-24 |
| 单元测试 | `npm run test` | 全部通过，覆盖 AI Schema 重试失败、真实 Provider 数字 ID/outline 数组/Deck 内容对象包裹规范化、保存失败本地草稿缓存、导出执行失败 Job 标记、导出 Job 失败/超时轮询错误、长中文文本布局边界 | 已通过，22 个文件，93 个用例，2026-06-24 |
| API/集成测试 | `npm run test:integration` | 覆盖 API、权限、TXT/PDF/DOCX 上传生成大纲、上传失败态、Job 入队、项目删除归档、导出目标缺失和 Job 轮询缺失错误 | 已通过，2 个文件通过，2 个文件按条件跳过，13 个用例通过，2026-06-24 |
| 导出回归 | `npm run test:export` | PPTX 结构有效；PDF 非空且可解析；受保护预览 URL 可用于 PDF 导出 | 已通过，6 个用例，2026-06-24 |
| E2E 闭环 | `npm run test:e2e` | 注册、生成、编辑入口、项目删除、PPTX/PDF 导出、TXT/PDF/DOCX 上传通过 | 已通过，5 个用例，2026-06-24 |
| 生产构建 | `npm run build` | 构建成功且包含 `/projects/[id]/export` 与 `/preview/decks/[id]` | 已通过，2026-06-24 |
| Docker 镜像构建 | `docker compose build app worker` | app/worker 镜像构建成功 | 已通过，2026-06-24 |
| Docker Compose 启动 | `docker compose up -d` | app、worker、Postgres、Redis、MinIO 健康；`/api/health` 返回 ok | 已通过，`{"status":"ok","service":"ai-ppt-mvp"}`，2026-06-24 |
| 真实基础设施 | `npm run test:infra` | Redis/BullMQ 与 S3/MinIO 可用 | 已通过，2 个用例，2026-06-24 |
| 人工验收样本生成 | `npm run acceptance:samples` | 生成 10 页 PPTX、PDF 和 `manifest.json`；脚本自动校验 PPTX slide 数与 PDF page 数等于 Deck slide 数 | 已通过，产物位于 `artifacts/acceptance/2026-06-24T05-53-11-400Z`，PPTX 10 slides，PDF 10 pages，2026-06-24 |
| 人工验收记录模板 | `npm run acceptance:record` | 基于最新样本 manifest 生成 `manual-acceptance-record.md`，包含样本路径、自动校验证据、PowerPoint/WPS/PDF 人工结论栏 | 已通过，产物位于 `artifacts/acceptance/2026-06-24T05-53-11-400Z/manual-acceptance-record.md`，2026-06-24 |
| 真实 AI 冒烟前置检查 | `npm run test:ai-smoke`（未配置真实 AI 变量） | 缺少真实 AI 配置时直接给出明确缺失项，不发起网络请求 | 已通过，缺少 `AI_PROVIDER`、`AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL` 时明确失败，2026-06-24 |
| 真实 AI 冒烟 | 配置 `AI_PROVIDER=openai-compatible`、`AI_BASE_URL`、`AI_API_KEY`、`AI_MODEL` 后执行 `npm run test:ai-smoke` | 真实 Provider 返回的 Outline 与 SlideContentList JSON 通过 Schema 校验 | 已通过，模型 `aicode`，2026-06-24 |

## 人工功能验收

| 项目 | 样本/环境 | 通过标准 | 当前结果 |
|---|---|---|---|
| PowerPoint 打开 PPTX | 10 页业务汇报样本 | 可打开，无修复提示，标题/正文/图片位置合理 | 待执行 |
| WPS 打开 PPTX | 同一 PPTX 样本 | 可打开，无修复提示，主要版式可读 | 待执行 |
| PDF 页数抽检 | 同一 Deck 导出的 PDF | 页数与 Deck slide 数一致，预览可读 | 待执行 |
| 长中文文本 UI/PPTX 抽检 | 长标题、长要点样本 | 不遮挡关键控件，不出现明显溢出；布局引擎已自动覆盖长中文截断、字号下限和画布边界 | 待执行 |
| 上传资料失败态 UI 抽检 | 空文件、错误扩展名、超限文件 | UI 显示可理解错误，不阻塞主题生成；API 层已自动覆盖错误扩展名、空文档解析失败、超限文件和主题生成不受阻塞 | 待执行 |
| 导出失败重试 | 临时关闭对象存储或浏览器导出依赖 | Job 标记失败，UI 可重新触发导出；API/客户端自动化已覆盖导出目标缺失、Job 查询缺失、Job FAILED 和轮询超时错误 | UI 抽检待执行 |
| 真实 AI 错误态抽检 | 临时配置错误 `AI_BASE_URL` 或无效 `AI_API_KEY` 后执行一次生成 | 失败时展示可重试错误，不破坏已有项目数据 | 待执行 |

## 发布记录

| 字段 | 内容 |
|---|---|
| 发布版本 |  |
| Git/包版本 |  |
| 验收日期 |  |
| 验收人 |  |
| 测试环境 |  |
| 已知风险 | 真实 AI 冒烟和 PowerPoint/WPS 人工打开验收需要发布前补证 |
| 发布结论 |  |
