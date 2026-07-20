import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { chromium } from 'playwright';
import type { SlideContent } from '@/lib/ai/schemas';
import { renderDeckPreviewHtml } from '@/lib/export/pdf';
import { buildDeck } from '@/lib/layout/build-deck';
import { builtinTemplates } from '@/lib/templates';

const outputDir = path.join(process.cwd(), 'artifacts', 'visual', 'templates-v2');
const content: SlideContent[] = [
  {
    outlineSlideId: 'cover',
    title: '年度增长战略与关键行动',
    subtitle: '面向管理层的阶段成果与下一步计划',
    bodyPoints: [],
    visualSuggestion: { type: 'none' },
    speakerNotes: '介绍汇报背景与目标。',
    layoutHint: 'cover'
  },
  {
    outlineSlideId: 'section',
    title: '核心洞察',
    bodyPoints: [],
    visualSuggestion: { type: 'none' },
    speakerNotes: '进入核心洞察章节。',
    layoutHint: 'section'
  },
  {
    outlineSlideId: 'body',
    title: '增长来自三个关键驱动因素',
    subtitle: '市场、产品与组织协同推进',
    bodyPoints: ['目标市场保持稳定增长', '核心体验持续提升转化率', '跨部门协作缩短交付周期'],
    visualSuggestion: { type: 'none' },
    speakerNotes: '依次解释三个驱动因素。',
    layoutHint: 'title-body'
  },
  {
    outlineSlideId: 'image',
    title: '从洞察到方案的落地路径',
    subtitle: '以用户价值为中心推进验证',
    bodyPoints: ['识别高价值场景', '完成小范围验证', '沉淀可复制的方法', '按阶段扩大应用范围'],
    visualSuggestion: { type: 'image', keywords: ['方案', '进度'] },
    speakerNotes: '结合图片说明落地路径。',
    layoutHint: 'image-text'
  },
  {
    outlineSlideId: 'quote',
    title: '',
    bodyPoints: ['真正有效的方案，是让复杂问题变得清晰、可执行、可衡量。'],
    visualSuggestion: { type: 'none' },
    speakerNotes: '停顿后强调可执行与可衡量。',
    layoutHint: 'quote'
  }
];

await mkdir(outputDir, { recursive: true });
const browser = await chromium.launch({ headless: true });

try {
  for (const template of builtinTemplates) {
    const { deck } = buildDeck({
      projectId: `visual-${template.id}`,
      title: template.name,
      template,
      slides: content
    });
    const html = renderDeckPreviewHtml(deck);
    await writeFile(path.join(outputDir, `${template.id}.html`), html, 'utf8');

    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    await page.setContent(html, { waitUntil: 'load' });
    const slides = page.locator('.slide');

    for (const [index, name] of ['cover', 'section', 'body', 'image-text', 'quote'].entries()) {
      await slides.nth(index).screenshot({ path: path.join(outputDir, `${template.id}-${name}.png`) });
    }
    await page.screenshot({
      path: path.join(outputDir, `${template.id}-contact-sheet.png`),
      fullPage: true
    });

    const audit = await page.evaluate(() => ({
      imageCount: document.querySelectorAll('img.image-element').length,
      unloadedImages: [...document.images].filter((image) => !image.complete || image.naturalWidth === 0).length,
      overflowingElements: [...document.querySelectorAll<HTMLElement>('.element')].filter(
        (element) => element.scrollWidth > element.clientWidth + 1 || element.scrollHeight > element.clientHeight + 1
      ).length,
      sectionTitle: (() => {
        const element = document.querySelectorAll<HTMLElement>('.slide')[1]?.querySelector<HTMLElement>('.text');
        if (!element) return null;
        const style = getComputedStyle(element);
        const bounds = element.getBoundingClientRect();
        return {
          color: style.color,
          justifyContent: style.justifyContent,
          left: Math.round(bounds.left),
          width: Math.round(bounds.width)
        };
      })()
    }));
    console.log(JSON.stringify({ template: template.id, ...audit }));
    await page.close();
  }
} finally {
  await browser.close();
}
