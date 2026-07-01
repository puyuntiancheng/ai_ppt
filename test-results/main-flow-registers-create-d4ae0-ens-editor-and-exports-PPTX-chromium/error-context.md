# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: main-flow.spec.mjs >> registers, creates a deck, opens editor, and exports PPTX
- Location: tests\e2e\main-flow.spec.mjs:5:1

# Error details

```
Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3100/projects/new
Call log:
  - navigating to "http://127.0.0.1:3100/projects/new", waiting until "load"

```

# Test source

```ts
  41  |     mimeType: 'image/png',
  42  |     buffer: createPixelPngBuffer()
  43  |   });
  44  |   await expect(page.getByTestId('slide-image-preview')).toBeVisible();
  45  |   await expect(page.getByTestId('save-status')).toContainText('已保存', {
  46  |     timeout: 8000
  47  |   });
  48  |   await page.getByTestId('open-export-page').click();
  49  |   await expect(page).toHaveURL(/\/projects\/.+\/export\?deckId=/);
  50  |   await expect(page.getByTestId('export-status')).toContainText('可导出');
  51  |   await expect(page.getByTestId('export-page-pptx')).toBeEnabled();
  52  | 
  53  |   const download = await clickAndDownload(page, 'export-page-pptx');
  54  | 
  55  |   expect(await download.failure()).toBeNull();
  56  |   expect(download.suggestedFilename()).toContain('.pptx');
  57  |   await expect(page.getByTestId('export-output')).toBeVisible();
  58  | });
  59  | 
  60  | test('uploads TXT context, generates a deck, and exports PDF', async ({ page }) => {
  61  |   const unique = Date.now();
  62  | 
  63  |   await registerAndOpenNewProject(page, unique);
  64  |   await page.getByTestId('project-document').setInputFiles({
  65  |     name: 'market-context.txt',
  66  |     mimeType: 'text/plain',
  67  |     buffer: Buffer.from(
  68  |       '新能源汽车市场保持增长，供应链韧性和智能座舱体验是管理层关注重点。',
  69  |       'utf8'
  70  |     )
  71  |   });
  72  |   await createProject(page, {
  73  |     title: `E2E Document Project ${unique}`,
  74  |     topic: '基于上传资料生成管理层汇报'
  75  |   });
  76  |   await generateDeckFromOutline(page);
  77  |   await expect(page.getByTestId('slide-stage')).toBeVisible();
  78  |   await expect(page.getByTestId('export-pdf')).toBeEnabled();
  79  | 
  80  |   const download = await clickAndDownload(page, 'export-pdf');
  81  | 
  82  |   expect(await download.failure()).toBeNull();
  83  |   expect(download.suggestedFilename()).toContain('.pdf');
  84  | });
  85  | 
  86  | test('deletes a project from the dashboard', async ({ page }) => {
  87  |   const unique = Date.now();
  88  |   const title = `Delete Project ${unique}`;
  89  | 
  90  |   await registerAndOpenNewProject(page, unique);
  91  |   await createProject(page, {
  92  |     title,
  93  |     topic: 'Project deletion smoke'
  94  |   });
  95  |   await page.goto('/dashboard');
  96  |   await expect(page.getByText(title, { exact: true })).toBeVisible();
  97  | 
  98  |   page.once('dialog', (dialog) => dialog.accept());
  99  |   await page.getByTestId('delete-project').click();
  100 |   await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  101 |   await expect(page.getByText('项目已删除')).toBeVisible();
  102 | });
  103 | 
  104 | for (const fixture of [
  105 |   {
  106 |     label: 'DOCX',
  107 |     name: 'strategy-brief.docx',
  108 |     mimeType:
  109 |       'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  110 |     buffer: () => createDocxBuffer('DOCX 资料显示，客户对自动生成 PPT 的编辑体验要求更高。')
  111 |   },
  112 |   {
  113 |     label: 'PDF',
  114 |     name: 'research-sample.pdf',
  115 |     mimeType: 'application/pdf',
  116 |     buffer: () => readFileSync('node_modules/pdf-parse/test/data/01-valid.pdf')
  117 |   }
  118 | ]) {
  119 |   test(`uploads ${fixture.label} context and generates an outline`, async ({ page }) => {
  120 |     const unique = Date.now();
  121 | 
  122 |     await registerAndOpenNewProject(page, unique);
  123 |     await page.getByTestId('project-document').setInputFiles({
  124 |       name: fixture.name,
  125 |       mimeType: fixture.mimeType,
  126 |       buffer: await fixture.buffer()
  127 |     });
  128 |     await createProject(page, {
  129 |       title: `E2E ${fixture.label} Document ${unique}`,
  130 |       topic: `基于 ${fixture.label} 资料生成管理层汇报`
  131 |     });
  132 | 
  133 |     await expect(page.getByTestId('generate-deck')).toBeEnabled();
  134 |   });
  135 | }
  136 | 
  137 | async function registerAndOpenNewProject(page, unique) {
  138 |   const email = `e2e-${unique}-${Math.random().toString(36).slice(2)}@example.com`;
  139 |   const password = 'password-123';
  140 | 
> 141 |   await page.goto('/projects/new');
      |              ^ Error: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3100/projects/new
  142 |   await expect(page).toHaveURL(/\/login/);
  143 | 
  144 |   await page.getByTestId('auth-register-tab').click();
  145 |   await page.getByTestId('auth-email').fill(email);
  146 |   await page.getByTestId('auth-name').fill('E2E User');
  147 |   await page.getByTestId('auth-password').fill(password);
  148 |   await page.getByTestId('auth-submit').click();
  149 |   await expect(page).toHaveURL(/\/projects\/new/);
  150 | }
  151 | 
  152 | async function createProject(page, input) {
  153 |   await page.getByTestId('project-title').fill(input.title);
  154 |   await page.getByTestId('project-topic').fill(input.topic);
  155 |   await page.getByTestId('project-template').selectOption('business-report');
  156 |   await page.getByTestId('generate-outline').click();
  157 |   await expect(page).toHaveURL(/\/projects\/.+\/outline\?jobId=/);
  158 |   await expect(page.getByTestId('generate-deck')).toBeEnabled();
  159 | }
  160 | 
  161 | async function generateDeckFromOutline(page) {
  162 |   await page.getByTestId('generate-deck').click();
  163 |   await expect(page).toHaveURL(/\/projects\/.+\/editor\?deckId=/);
  164 | }
  165 | 
  166 | async function clickAndDownload(page, testId) {
  167 |   const downloadPromise = page.waitForEvent('download');
  168 |   await page.getByTestId(testId).click();
  169 |   return downloadPromise;
  170 | }
  171 | 
  172 | async function createDocxBuffer(text) {
  173 |   const zip = new JSZip();
  174 |   zip.file(
  175 |     '[Content_Types].xml',
  176 |     `<?xml version="1.0" encoding="UTF-8"?>
  177 |     <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  178 |       <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  179 |       <Default Extension="xml" ContentType="application/xml"/>
  180 |       <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
  181 |     </Types>`
  182 |   );
  183 |   zip.folder('_rels')?.file(
  184 |     '.rels',
  185 |     `<?xml version="1.0" encoding="UTF-8"?>
  186 |     <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  187 |       <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
  188 |     </Relationships>`
  189 |   );
  190 |   zip.folder('word')?.file(
  191 |     'document.xml',
  192 |     `<?xml version="1.0" encoding="UTF-8"?>
  193 |     <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
  194 |       <w:body>
  195 |         <w:p><w:r><w:t>${escapeXml(text)}</w:t></w:r></w:p>
  196 |       </w:body>
  197 |     </w:document>`
  198 |   );
  199 | 
  200 |   return Buffer.from(await zip.generateAsync({ type: 'uint8array' }));
  201 | }
  202 | 
  203 | function escapeXml(value) {
  204 |   return value
  205 |     .replace(/&/g, '&amp;')
  206 |     .replace(/</g, '&lt;')
  207 |     .replace(/>/g, '&gt;')
  208 |     .replace(/"/g, '&quot;');
  209 | }
  210 | 
  211 | function createPixelPngBuffer() {
  212 |   return Buffer.from(
  213 |     'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
  214 |     'base64'
  215 |   );
  216 | }
  217 | 
```