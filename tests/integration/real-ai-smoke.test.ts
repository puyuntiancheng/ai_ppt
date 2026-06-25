import { describe, expect, it } from 'vitest';
import { createAIProviderFromEnv } from '@/lib/ai/factory';
import { outlineSchema, slideContentListSchema } from '@/lib/ai/schemas';

const shouldRun = process.env.RUN_REAL_AI_SMOKE === 'true';
const describeRealAI = shouldRun ? describe : describe.skip;

describeRealAI('real AI provider smoke', () => {
  it('generates schema-valid outline JSON through the configured provider', async () => {
    expect(process.env.AI_PROVIDER).toBe('openai-compatible');

    const provider = createAIProviderFromEnv();
    const outline = await provider.generateJson({
      systemPrompt:
        '你是 AI PPT MVP 的发布前冒烟测试助手。只输出符合 schema 的 JSON，不输出 Markdown。',
      userPrompt:
        '为“AI PPT MVP 发布冒烟”生成 2 页中文演示大纲。返回 JSON 字段必须包含 title、language、slides；每个 slide 必须包含 id、title、purpose、keyPoints、layoutHint；layoutHint 使用 title-body 或 summary。',
      schemaName: 'Outline',
      schema: outlineSchema,
      temperature: 0.1,
      timeoutMs: 60000
    });

    expect(outline.language).toBe('zh-CN');
    expect(outline.slides.length).toBeGreaterThanOrEqual(1);
    expect(outline.slides.length).toBeLessThanOrEqual(2);
  });

  it('generates schema-valid slide content JSON through the configured provider', async () => {
    expect(process.env.AI_PROVIDER).toBe('openai-compatible');

    const provider = createAIProviderFromEnv();
    const slideContent = await provider.generateJson({
      systemPrompt:
        'Generate structured slide content. Return only one JSON array. Each item must include outlineSlideId, title, bodyPoints, layoutHint.',
      userPrompt:
        '{"title":"AI PPT MVP smoke","language":"zh-CN","slides":[{"id":"slide_1","title":"Overview","purpose":"Introduce the product","keyPoints":["AI outline","Deck generation","Export"],"layoutHint":"title-body"}]}',
      schemaName: 'SlideContentList',
      schema: slideContentListSchema,
      temperature: 0.1,
      timeoutMs: 60000
    });

    expect(slideContent).toHaveLength(1);
    expect(slideContent[0].outlineSlideId).toBe('slide_1');
    expect(slideContent[0].bodyPoints.length).toBeGreaterThan(0);
  });
});

describe.skipIf(shouldRun)('real AI provider smoke', () => {
  it('is skipped unless RUN_REAL_AI_SMOKE=true is set by npm run test:ai-smoke', () => {
    expect(shouldRun).toBe(false);
  });
});
