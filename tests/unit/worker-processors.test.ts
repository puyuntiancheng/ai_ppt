import { describe, expect, it } from 'vitest';
import type { AIProvider, GenerateJsonInput } from '@/lib/ai/provider';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { JOB_QUEUE_RULES } from '@/lib/queue/job-config';
import { getTemplateById } from '@/lib/templates';
import { parseDocumentProcessor } from '@/worker/processors/parse-document';
import {
  buildOutlinePrompt,
  generateOutlineProcessor
} from '@/worker/processors/generate-outline';
import { generateDeckProcessor } from '@/worker/processors/generate-deck';
import {
  exportPptxProcessor,
  PPTX_MIME_TYPE
} from '@/worker/processors/export-pptx';

describe('worker processors', () => {
  it('parses document text and returns a summary', async () => {
    const result = await parseDocumentProcessor({
      fileName: 'brief.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from('新能源汽车市场增长迅速，供应链能力正在成为关键。', 'utf8')
    });

    expect(result.text).toContain('新能源汽车市场');
    expect(result.summaryText).toContain('供应链能力');
    expect(result.charCount).toBe(result.text.length);
  });

  it('builds an outline prompt with document context', () => {
    const prompt = buildOutlinePrompt({
      aiProvider: new MockAIProvider(),
      topic: '新能源汽车',
      audience: '管理层',
      pageCount: 8,
      tone: '专业',
      language: 'zh-CN',
      documentContext: 'brief.txt:\n行业销量持续增长。'
    });

    expect(prompt).toContain('Topic: 新能源汽车');
    expect(prompt).toContain('Audience: 管理层');
    expect(prompt).toContain('Document context');
    expect(prompt).toContain('行业销量持续增长');
  });

  it('generates an outline, builds a deck, and exports PPTX', async () => {
    const aiProvider = new MockAIProvider();
    const outline = await generateOutlineProcessor({
      aiProvider,
      topic: '新能源汽车',
      pageCount: 8,
      language: 'zh-CN'
    });
    const deckResult = await generateDeckProcessor({
      aiProvider,
      projectId: 'project_worker',
      template: getTemplateById('business-report'),
      outline
    });
    const exportResult = await exportPptxProcessor({ deck: deckResult.deck });

    expect(outline.slides).toHaveLength(8);
    expect(deckResult.deck.slides.length).toBe(outline.slides.length);
    expect(exportResult.mimeType).toBe(PPTX_MIME_TYPE);
    expect(exportResult.size).toBeGreaterThan(0);
    expect(exportResult.buffer.subarray(0, 2).toString()).toBe('PK');
  });

  it('passes MVP queue timeouts to AI provider calls', async () => {
    const calls: Array<{ schemaName: string; timeoutMs?: number }> = [];
    const aiProvider = {
      async generateJson<T>(input: GenerateJsonInput<T>): Promise<T> {
        calls.push({
          schemaName: input.schemaName,
          timeoutMs: input.timeoutMs
        });

        if (input.schemaName === 'Outline') {
          return input.schema.parse({
            title: 'Timeout Check',
            language: 'zh-CN',
            slides: [
              {
                id: 'outline_slide_1',
                title: '第一页',
                purpose: '验证超时配置',
                keyPoints: ['重点一', '重点二'],
                layoutHint: 'title-body'
              }
            ]
          });
        }

        return input.schema.parse([
          {
            outlineSlideId: 'outline_slide_1',
            title: '第一页',
            bodyPoints: ['重点一', '重点二'],
            visualSuggestion: { type: 'none' },
            layoutHint: 'title-body'
          }
        ]);
      }
    } satisfies AIProvider;

    const outline = await generateOutlineProcessor({
      aiProvider,
      topic: '超时配置',
      pageCount: 1,
      language: 'zh-CN'
    });

    await generateDeckProcessor({
      aiProvider,
      projectId: 'project_timeout',
      template: getTemplateById('business-report'),
      outline
    });

    expect(calls).toEqual([
      {
        schemaName: 'Outline',
        timeoutMs: JOB_QUEUE_RULES.GENERATE_OUTLINE.timeoutMs
      },
      {
        schemaName: 'SlideContentList',
        timeoutMs: JOB_QUEUE_RULES.GENERATE_DECK.timeoutMs
      }
    ]);
  });
});
