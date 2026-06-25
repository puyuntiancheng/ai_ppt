# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: main-flow.spec.mjs >> uploads TXT context, generates a deck, and exports PDF
- Location: tests\e2e\main-flow.spec.mjs:60:1

# Error details

```
Test timeout of 60000ms exceeded.
```

```
Error: page.waitForEvent: Test timeout of 60000ms exceeded.
=========================== logs ===========================
waiting for event "download"
============================================================
```

# Page snapshot

```yaml
- generic [active] [ref=e1]:
  - alert [ref=e2]
  - generic [ref=e3]:
    - complementary [ref=e4]:
      - generic [ref=e5]:
        - strong [ref=e6]: AI PPT MVP
        - link "项目列表" [ref=e7] [cursor=pointer]:
          - /url: /dashboard
        - link "新建项目" [ref=e8] [cursor=pointer]:
          - /url: /projects/new
    - main [ref=e9]:
      - generic [ref=e10]:
        - generic [ref=e11]:
          - generic [ref=e12]:
            - heading "新能源汽车市场洞察与管理层汇报" [level=1] [ref=e13]
            - paragraph [ref=e14]: 已保存 · revision 1
          - generic [ref=e15]:
            - button "撤销" [disabled] [ref=e16]
            - button "重做" [disabled] [ref=e17]
            - button "保存" [ref=e18] [cursor=pointer]
            - button "导出 PPTX" [ref=e19] [cursor=pointer]
            - button "导出 PDF" [ref=e20] [cursor=pointer]
            - link "导出页" [ref=e21] [cursor=pointer]:
              - /url: /projects/cmqrtpqda0009cgx4sbxteilc/export?deckId=deck_egipcwg4sn
        - generic [ref=e22]:
          - complementary [ref=e23]:
            - generic [ref=e24]:
              - button "新增页面" [ref=e25] [cursor=pointer]
              - generic [ref=e26]:
                - button "复制页面" [ref=e27] [cursor=pointer]
                - button "删除页面" [ref=e28] [cursor=pointer]
            - generic [ref=e29]:
              - button "1. 封面：新能源汽车市场洞察" [ref=e30] [cursor=pointer]
              - button "上移页面" [disabled] [ref=e31]: ↑
              - button "下移页面" [ref=e32] [cursor=pointer]: ↓
            - generic [ref=e33]:
              - button "2. 目录与汇报框架" [ref=e34] [cursor=pointer]
              - button "上移页面" [ref=e35] [cursor=pointer]: ↑
              - button "下移页面" [ref=e36] [cursor=pointer]: ↓
            - generic [ref=e37]:
              - button "3. 市场宏观环境：持续增长态势" [ref=e38] [cursor=pointer]
              - button "上移页面" [ref=e39] [cursor=pointer]: ↑
              - button "下移页面" [ref=e40] [cursor=pointer]: ↓
            - generic [ref=e41]:
              - button "4. 管理层关注焦点一：供应链韧性" [ref=e42] [cursor=pointer]
              - button "上移页面" [ref=e43] [cursor=pointer]: ↑
              - button "下移页面" [ref=e44] [cursor=pointer]: ↓
            - generic [ref=e45]:
              - button "5. 供应链现状与挑战分析" [ref=e46] [cursor=pointer]
              - button "上移页面" [ref=e47] [cursor=pointer]: ↑
              - button "下移页面" [ref=e48] [cursor=pointer]: ↓
            - generic [ref=e49]:
              - button "6. 提升供应链韧性的战略举措" [ref=e50] [cursor=pointer]
              - button "上移页面" [ref=e51] [cursor=pointer]: ↑
              - button "下移页面" [ref=e52] [cursor=pointer]: ↓
            - generic [ref=e53]:
              - button "7. 管理层关注焦点二：智能座舱体验" [ref=e54] [cursor=pointer]
              - button "上移页面" [ref=e55] [cursor=pointer]: ↑
              - button "下移页面" [ref=e56] [cursor=pointer]: ↓
            - generic [ref=e57]:
              - button "8. 智能座舱体验趋势洞察" [ref=e58] [cursor=pointer]
              - button "上移页面" [ref=e59] [cursor=pointer]: ↑
              - button "下移页面" [ref=e60] [cursor=pointer]: ↓
            - generic [ref=e61]:
              - button "9. 优化智能座舱体验的行动建议" [ref=e62] [cursor=pointer]
              - button "上移页面" [ref=e63] [cursor=pointer]: ↑
              - button "下移页面" [ref=e64] [cursor=pointer]: ↓
            - generic [ref=e65]:
              - button "10. 总结与下一步行动计划" [ref=e66] [cursor=pointer]
              - button "上移页面" [ref=e67] [cursor=pointer]: ↑
              - button "下移页面" [disabled] [ref=e68]: ↓
          - button "文本元素" [ref=e71]:
            - generic "移动文本元素" [ref=e72]
            - textbox "直接编辑文本" [ref=e73]: 封面：新能源汽车市场洞察
            - generic "缩放元素" [ref=e74]
          - complementary [ref=e75]:
            - heading "属性" [level=2] [ref=e76]
            - generic [ref=e77]:
              - generic [ref=e78]: 页面标题
              - textbox "页面标题" [ref=e79]: 封面：新能源汽车市场洞察
            - generic [ref=e80]:
              - heading "位置与尺寸" [level=3] [ref=e81]
              - generic [ref=e82]:
                - generic [ref=e83]:
                  - generic [ref=e84]: X
                  - spinbutton [ref=e85]: "0.8"
                - generic [ref=e86]:
                  - generic [ref=e87]: "Y"
                  - spinbutton [ref=e88]: "2.1"
                - generic [ref=e89]:
                  - generic [ref=e90]: 宽
                  - spinbutton [ref=e91]: "8.5"
                - generic [ref=e92]:
                  - generic [ref=e93]: 高
                  - spinbutton [ref=e94]: "1"
              - generic [ref=e95]:
                - generic [ref=e96]:
                  - generic [ref=e97]: 旋转
                  - spinbutton [ref=e98]: "0"
                - generic [ref=e99]:
                  - generic [ref=e100]: 透明度
                  - spinbutton [ref=e101]: "1"
            - generic [ref=e102]:
              - button "复制" [ref=e103] [cursor=pointer]
              - button "删除" [ref=e104] [cursor=pointer]
            - generic [ref=e105]:
              - heading "文字样式" [level=3] [ref=e106]
              - generic [ref=e107]:
                - generic [ref=e108]:
                  - generic [ref=e109]: 字号
                  - spinbutton [ref=e110]: "34"
                - generic [ref=e111]:
                  - generic [ref=e112]: 颜色
                  - textbox [ref=e113]: "#0f172a"
              - generic [ref=e114]:
                - generic [ref=e115]:
                  - checkbox "加粗" [checked] [ref=e116]
                  - text: 加粗
                - generic [ref=e117]:
                  - checkbox "斜体" [ref=e118]
                  - text: 斜体
              - generic [ref=e119]:
                - generic [ref=e120]: 对齐
                - combobox "对齐" [ref=e121]:
                  - option "左对齐" [selected]
                  - option "居中"
                  - option "右对齐"
            - generic [ref=e122]:
              - generic [ref=e123]: 替换为图片
              - button "替换为图片" [ref=e124]
```

# Test source

```ts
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
  163 |   await expect(page).toHaveURL(/\/projects\/.+\/editor\?deckId=/);
  164 | }
  165 | 
  166 | async function clickAndDownload(page, testId) {
> 167 |   const downloadPromise = page.waitForEvent('download');
      |                                ^ Error: page.waitForEvent: Test timeout of 60000ms exceeded.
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