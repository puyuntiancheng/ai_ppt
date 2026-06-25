import { describe, expect, it } from 'vitest';
import { slideContentListSchema, type SlideContent } from '@/lib/ai/schemas';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { getTemplateById } from '@/lib/templates';
import { buildDeck } from '@/lib/layout/build-deck';
import { fitText } from '@/lib/layout/text-fit';
import { SLIDE_HEIGHT_IN, SLIDE_WIDTH_IN } from '@/lib/deck/schema';

describe('layout engine', () => {
  it('builds a valid deck from mock slide content', async () => {
    const provider = new MockAIProvider();
    const slideContent = await provider.generateJson({
      systemPrompt: '',
      userPrompt: '',
      schemaName: 'SlideContentList',
      schema: slideContentListSchema
    });

    const result = buildDeck({
      projectId: 'project_1',
      title: '新能源汽车行业趋势分析',
      template: getTemplateById('business-report'),
      slides: slideContent
    });

    expect(result.deck.schemaVersion).toBe(1);
    expect(result.deck.slides).toHaveLength(10);
    expect(result.deck.slides[0].elements.length).toBeGreaterThan(0);
    expect(result.warnings.some((warning) => warning.code === 'CHART_PLACEHOLDER_CREATED')).toBe(true);
  });

  it('fits long text by truncating and reducing line height', () => {
    const result = fitText({
      text: '这是一段非常长的中文文本'.repeat(20),
      fontSize: 18,
      minFontSize: 14,
      maxChars: 30
    });

    expect(result.truncated).toBe(true);
    expect(result.text.endsWith('...')).toBe(true);
    expect(result.fontSize).toBe(16);
    expect(result.lineHeight).toBe(1.1);
  });

  it('builds bounded elements and warnings for long Chinese slide text', () => {
    const longContent: SlideContent[] = [
      {
        outlineSlideId: 'outline_long_1',
        title: '这是一个用于验证中文长标题不会破坏版式边界的超长页面标题'.repeat(3),
        bodyPoints: Array.from({ length: 8 }, (_, index) =>
          `第${index + 1}条关键要点包含非常长的中文描述，用来验证正文被截断、字号收敛，并且不会越过幻灯片画布边界。`.repeat(4)
        ),
        visualSuggestion: { type: 'none' },
        speakerNotes: '长中文文本布局测试',
        layoutHint: 'title-body'
      }
    ];

    const result = buildDeck({
      projectId: 'project_long_text',
      title: '长中文文本布局测试',
      template: getTemplateById('business-report'),
      slides: longContent
    });
    const slide = result.deck.slides[0];
    const textElements = slide.elements.filter((element) => element.type === 'text');

    expect(result.warnings.some((warning) => warning.code === 'TEXT_OVERFLOW')).toBe(true);
    expect(textElements.some((element) => element.text.endsWith('...'))).toBe(true);

    for (const element of slide.elements) {
      expect(element.x).toBeGreaterThanOrEqual(0);
      expect(element.y).toBeGreaterThanOrEqual(0);
      expect(element.x + element.w).toBeLessThanOrEqual(SLIDE_WIDTH_IN);
      expect(element.y + element.h).toBeLessThanOrEqual(SLIDE_HEIGHT_IN);
    }

    for (const element of textElements) {
      expect(element.fontSize).toBeGreaterThanOrEqual(14);
      expect(element.lineHeight).toBeGreaterThanOrEqual(1.1);
    }
  });
});
