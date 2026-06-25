import { readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

type AcceptanceManifest = {
  generatedAt: string;
  deck: {
    title: string;
    slideCount: number;
    template: string;
  };
  files: Array<{
    fileName: string;
    mimeType: string;
    size: number;
    automatedChecks?: Record<string, unknown>;
    manualAcceptance?: string[];
  }>;
  layoutWarnings?: Array<{
    slideIndex: number;
    code: string;
    message: string;
  }>;
};

const manifestPath = process.env.ACCEPTANCE_MANIFEST
  ? path.resolve(process.env.ACCEPTANCE_MANIFEST)
  : await findLatestManifest();
const manifestDir = path.dirname(manifestPath);
const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as AcceptanceManifest;
const recordPath =
  process.env.ACCEPTANCE_RECORD ??
  path.join(manifestDir, 'manual-acceptance-record.md');

await writeFile(recordPath, renderRecord(manifest, manifestDir), 'utf8');

console.log(`Manual acceptance record created at ${recordPath}`);

async function findLatestManifest() {
  const acceptanceRoot = path.join(process.cwd(), 'artifacts', 'acceptance');
  const entries = await readdir(acceptanceRoot, { withFileTypes: true });
  const latest = entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort()
    .at(-1);

  if (!latest) {
    throw new Error('No acceptance sample directory found. Run npm run acceptance:samples first.');
  }

  return path.join(acceptanceRoot, latest, 'manifest.json');
}

function renderRecord(manifest: AcceptanceManifest, manifestDir: string) {
  const pptx = manifest.files.find((file) => file.fileName.endsWith('.pptx'));
  const pdf = manifest.files.find((file) => file.fileName.endsWith('.pdf'));
  const generatedAt = new Date().toISOString();

  return `# AI PPT MVP 人工验收记录

> 本记录由 \`npm run acceptance:record\` 生成。执行人需要填写环境、结论和备注。

## 样本信息

| 字段 | 内容 |
|---|---|
| 记录生成时间 | ${generatedAt} |
| 样本目录 | \`${relativePath(manifestDir)}\` |
| 样本生成时间 | ${manifest.generatedAt} |
| Deck 标题 | ${manifest.deck.title} |
| 模板 | ${manifest.deck.template} |
| Deck 页数 | ${manifest.deck.slideCount} |
| PPTX 文件 | \`${pptx?.fileName ?? ''}\` |
| PDF 文件 | \`${pdf?.fileName ?? ''}\` |

## 自动校验证据

| 文件 | MIME | 大小 | 自动校验 |
|---|---|---:|---|
${manifest.files
  .map(
    (file) =>
      `| \`${file.fileName}\` | ${file.mimeType} | ${file.size} | ${formatChecks(file.automatedChecks)} |`
  )
  .join('\n')}

## 人工验收项

| 项目 | 样本/环境 | 通过标准 | 结论 | 执行人 | 时间 | 备注 |
|---|---|---|---|---|---|---|
| PowerPoint 打开 PPTX | \`${pptx?.fileName ?? ''}\` / PowerPoint 版本： | 可打开，无修复提示，标题/正文/图片位置合理 | 待执行 |  |  |  |
| WPS 打开 PPTX | \`${pptx?.fileName ?? ''}\` / WPS 版本： | 可打开，无修复提示，主要版式可读 | 待执行 |  |  |  |
| PDF 页数抽检 | \`${pdf?.fileName ?? ''}\` / PDF 阅读器： | 页数为 ${manifest.deck.slideCount}，页面可读且非空白 | 待执行 |  |  |  |
| 长中文文本抽检 | 生成样本和编辑器页面 | 不遮挡关键控件，不出现明显溢出 | 待执行 |  |  |  |

## 布局告警

${formatWarnings(manifest.layoutWarnings)}

## 发布结论

| 字段 | 内容 |
|---|---|
| 是否通过人工验收 | 待填写 |
| 已知风险 | 待填写 |
| 发布建议 | 待填写 |
`;
}

function formatChecks(checks: Record<string, unknown> | undefined) {
  if (!checks) {
    return '';
  }

  return Object.entries(checks)
    .map(([key, value]) => `${key}=${String(value)}`)
    .join(', ');
}

function formatWarnings(warnings: AcceptanceManifest['layoutWarnings']) {
  if (!warnings || warnings.length === 0) {
    return '无。';
  }

  return warnings
    .map(
      (warning) =>
        `- slide ${warning.slideIndex + 1}: ${warning.code} - ${warning.message}`
    )
    .join('\n');
}

function relativePath(targetPath: string) {
  return path.relative(process.cwd(), targetPath).replace(/\\/g, '/');
}
