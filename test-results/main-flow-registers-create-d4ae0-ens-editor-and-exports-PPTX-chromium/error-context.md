# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: main-flow.spec.mjs >> registers, creates a deck, opens editor, and exports PPTX
- Location: tests\e2e\main-flow.spec.mjs:5:1

# Error details

```
Error: expect(page).toHaveURL(expected) failed

Expected pattern: /\/projects\/.+\/editor\?deckId=/
Received string:  "http://127.0.0.1:3100/projects/cmqrtpc0f0002cgx4gkc3g32g/outline?jobId=cmqrtpc590004cgx4v9v9wtaf"
Timeout: 15000ms

Call log:
  - Expect "toHaveURL" with timeout 15000ms
    33 × unexpected value "http://127.0.0.1:3100/projects/cmqrtpc0f0002cgx4gkc3g32g/outline?jobId=cmqrtpc590004cgx4v9v9wtaf"

```

```yaml
- alert
- complementary:
  - strong: AI PPT MVP
  - link "项目列表":
    - /url: /dashboard
  - link "新建项目":
    - /url: /projects/new
- main:
  - heading "确认大纲" [level=1]
  - paragraph: 检查页面结构后生成可编辑 Deck。
  - button "生成 Deck"
  - paragraph: 生成 Deck 中
  - text: 标题
  - textbox "标题": AI PPT MVP Demo
  - text: 第 1 页标题
  - textbox "第 1 页标题": Market Context
  - text: 要点
  - textbox "要点": Market Context key point 1 Market Context key point 2 Market Context key point 3
  - text: 第 2 页标题
  - textbox "第 2 页标题": Audience Pain Points
  - text: 要点
  - textbox "要点": Audience Pain Points key point 1 Audience Pain Points key point 2 Audience Pain Points key point 3
  - text: 第 3 页标题
  - textbox "第 3 页标题": Core Opportunity
  - text: 要点
  - textbox "要点": Core Opportunity key point 1 Core Opportunity key point 2 Core Opportunity key point 3
  - text: 第 4 页标题
  - textbox "第 4 页标题": Solution Overview
  - text: 要点
  - textbox "要点": Solution Overview key point 1 Solution Overview key point 2 Solution Overview key point 3
  - text: 第 5 页标题
  - textbox "第 5 页标题": Product Workflow
  - text: 要点
  - textbox "要点": Product Workflow key point 1 Product Workflow key point 2 Product Workflow key point 3
  - text: 第 6 页标题
  - textbox "第 6 页标题": Content Generation
  - text: 要点
  - textbox "要点": Content Generation key point 1 Content Generation key point 2 Content Generation key point 3
  - text: 第 7 页标题
  - textbox "第 7 页标题": Editing Experience
  - text: 要点
  - textbox "要点": Editing Experience key point 1 Editing Experience key point 2 Editing Experience key point 3
  - text: 第 8 页标题
  - textbox "第 8 页标题": Export Quality
  - text: 要点
  - textbox "要点": Export Quality key point 1 Export Quality key point 2 Export Quality key point 3
  - text: 第 9 页标题
  - textbox "第 9 页标题": Operational Risks
  - text: 要点
  - textbox "要点": Operational Risks key point 1 Operational Risks key point 2 Operational Risks key point 3
  - text: 第 10 页标题
  - textbox "第 10 页标题": Next Steps
  - text: 要点
  - textbox "要点": Next Steps key point 1 Next Steps key point 2 Next Steps key point 3
```

# Test source

```ts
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
  141 |   await page.goto('/projects/new');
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
> 163 |   await expect(page).toHaveURL(/\/projects\/.+\/editor\?deckId=/);
      |                      ^ Error: expect(page).toHaveURL(expected) failed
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