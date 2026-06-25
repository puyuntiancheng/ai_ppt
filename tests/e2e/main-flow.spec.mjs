import { expect, test } from '@playwright/test';
import JSZip from 'jszip';
import { readFileSync } from 'node:fs';

test('registers, creates a deck, opens editor, and exports PPTX', async ({ page }) => {
  const unique = Date.now();

  await registerAndOpenNewProject(page, unique);
  await createProject(page, {
    title: `E2E Project ${unique}`,
    topic: 'AI PPT MVP end to end smoke'
  });
  await generateDeckFromOutline(page);
  await expect(page.getByTestId('slide-stage')).toBeVisible();
  const initialSlideCount = await page.getByTestId('slide-thumbnail').count();

  expect(initialSlideCount).toBeGreaterThanOrEqual(8);
  expect(initialSlideCount).toBeLessThanOrEqual(12);

  await page.getByTestId('add-slide').click();
  await expect(page.getByTestId('slide-thumbnail')).toHaveCount(initialSlideCount + 1);
  await expect(page.getByTestId('undo-edit')).toBeEnabled();
  await page.getByTestId('undo-edit').click();
  await expect(page.getByTestId('slide-thumbnail')).toHaveCount(initialSlideCount);
  await expect(page.getByTestId('redo-edit')).toBeEnabled();
  await page.getByTestId('redo-edit').click();
  await expect(page.getByTestId('slide-thumbnail')).toHaveCount(initialSlideCount + 1);

  const textElement = page.getByTestId('slide-element-text').first();
  await textElement.click();
  const textBox = await textElement.boundingBox();

  expect(textBox).toBeTruthy();
  await page.mouse.move(textBox.x + 6, textBox.y + 6);
  await page.mouse.down();
  await page.mouse.move(textBox.x + 46, textBox.y + 26);
  await page.mouse.up();
  await expect(page.getByTestId('image-replace-input')).toBeVisible();
  await page.getByTestId('image-replace-input').setInputFiles({
    name: 'uploaded-chart.png',
    mimeType: 'image/png',
    buffer: createPixelPngBuffer()
  });
  await expect(page.getByTestId('slide-image-preview')).toBeVisible();
  await expect(page.getByTestId('save-status')).toContainText('已保存', {
    timeout: 8000
  });
  await page.getByTestId('open-export-page').click();
  await expect(page).toHaveURL(/\/projects\/.+\/export\?deckId=/);
  await expect(page.getByTestId('export-status')).toContainText('可导出');
  await expect(page.getByTestId('export-page-pptx')).toBeEnabled();

  const download = await clickAndDownload(page, 'export-page-pptx');

  expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toContain('.pptx');
  await expect(page.getByTestId('export-output')).toBeVisible();
});

test('uploads TXT context, generates a deck, and exports PDF', async ({ page }) => {
  const unique = Date.now();

  await registerAndOpenNewProject(page, unique);
  await page.getByTestId('project-document').setInputFiles({
    name: 'market-context.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(
      '新能源汽车市场保持增长，供应链韧性和智能座舱体验是管理层关注重点。',
      'utf8'
    )
  });
  await createProject(page, {
    title: `E2E Document Project ${unique}`,
    topic: '基于上传资料生成管理层汇报'
  });
  await generateDeckFromOutline(page);
  await expect(page.getByTestId('slide-stage')).toBeVisible();
  await expect(page.getByTestId('export-pdf')).toBeEnabled();

  const download = await clickAndDownload(page, 'export-pdf');

  expect(await download.failure()).toBeNull();
  expect(download.suggestedFilename()).toContain('.pdf');
});

test('deletes a project from the dashboard', async ({ page }) => {
  const unique = Date.now();
  const title = `Delete Project ${unique}`;

  await registerAndOpenNewProject(page, unique);
  await createProject(page, {
    title,
    topic: 'Project deletion smoke'
  });
  await page.goto('/dashboard');
  await expect(page.getByText(title, { exact: true })).toBeVisible();

  page.once('dialog', (dialog) => dialog.accept());
  await page.getByTestId('delete-project').click();
  await expect(page.getByText(title, { exact: true })).toHaveCount(0);
  await expect(page.getByText('项目已删除')).toBeVisible();
});

for (const fixture of [
  {
    label: 'DOCX',
    name: 'strategy-brief.docx',
    mimeType:
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: () => createDocxBuffer('DOCX 资料显示，客户对自动生成 PPT 的编辑体验要求更高。')
  },
  {
    label: 'PDF',
    name: 'research-sample.pdf',
    mimeType: 'application/pdf',
    buffer: () => readFileSync('node_modules/pdf-parse/test/data/01-valid.pdf')
  }
]) {
  test(`uploads ${fixture.label} context and generates an outline`, async ({ page }) => {
    const unique = Date.now();

    await registerAndOpenNewProject(page, unique);
    await page.getByTestId('project-document').setInputFiles({
      name: fixture.name,
      mimeType: fixture.mimeType,
      buffer: await fixture.buffer()
    });
    await createProject(page, {
      title: `E2E ${fixture.label} Document ${unique}`,
      topic: `基于 ${fixture.label} 资料生成管理层汇报`
    });

    await expect(page.getByTestId('generate-deck')).toBeEnabled();
  });
}

async function registerAndOpenNewProject(page, unique) {
  const email = `e2e-${unique}-${Math.random().toString(36).slice(2)}@example.com`;
  const password = 'password-123';

  await page.goto('/projects/new');
  await expect(page).toHaveURL(/\/login/);

  await page.getByTestId('auth-register-tab').click();
  await page.getByTestId('auth-email').fill(email);
  await page.getByTestId('auth-name').fill('E2E User');
  await page.getByTestId('auth-password').fill(password);
  await page.getByTestId('auth-submit').click();
  await expect(page).toHaveURL(/\/projects\/new/);
}

async function createProject(page, input) {
  await page.getByTestId('project-title').fill(input.title);
  await page.getByTestId('project-topic').fill(input.topic);
  await page.getByTestId('project-template').selectOption('business-report');
  await page.getByTestId('generate-outline').click();
  await expect(page).toHaveURL(/\/projects\/.+\/outline\?jobId=/);
  await expect(page.getByTestId('generate-deck')).toBeEnabled();
}

async function generateDeckFromOutline(page) {
  await page.getByTestId('generate-deck').click();
  await expect(page).toHaveURL(/\/projects\/.+\/editor\?deckId=/);
}

async function clickAndDownload(page, testId) {
  const downloadPromise = page.waitForEvent('download');
  await page.getByTestId(testId).click();
  return downloadPromise;
}

async function createDocxBuffer(text) {
  const zip = new JSZip();
  zip.file(
    '[Content_Types].xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
      <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
      <Default Extension="xml" ContentType="application/xml"/>
      <Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>
    </Types>`
  );
  zip.folder('_rels')?.file(
    '.rels',
    `<?xml version="1.0" encoding="UTF-8"?>
    <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
      <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>
    </Relationships>`
  );
  zip.folder('word')?.file(
    'document.xml',
    `<?xml version="1.0" encoding="UTF-8"?>
    <w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main">
      <w:body>
        <w:p><w:r><w:t>${escapeXml(text)}</w:t></w:r></w:p>
      </w:body>
    </w:document>`
  );

  return Buffer.from(await zip.generateAsync({ type: 'uint8array' }));
}

function escapeXml(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function createPixelPngBuffer() {
  return Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/p9sAAAAASUVORK5CYII=',
    'base64'
  );
}
