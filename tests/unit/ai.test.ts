import { afterEach, describe, expect, it, vi } from 'vitest';
import { createAIProvider } from '@/lib/ai/factory';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { OpenAICompatibleProvider } from '@/lib/ai/openai-compatible-provider';
import { outlineSchema, slideContentListSchema } from '@/lib/ai/schemas';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('mock AI provider', () => {
  it('returns deterministic outline fixture data', async () => {
    const provider = new MockAIProvider();
    const outline = await provider.generateJson({
      systemPrompt: '',
      userPrompt: 'Target page count: 10',
      schemaName: 'Outline',
      schema: outlineSchema
    });

    expect(outline.language).toBe('zh-CN');
    expect(outline.slides).toHaveLength(10);
  });

  it('returns deterministic slide content fixture data', async () => {
    const provider = new MockAIProvider();
    const outline = await provider.generateJson({
      systemPrompt: '',
      userPrompt: 'Target page count: 10',
      schemaName: 'Outline',
      schema: outlineSchema
    });
    const slides = await provider.generateJson({
      systemPrompt: '',
      userPrompt: JSON.stringify(outline),
      schemaName: 'SlideContentList',
      schema: slideContentListSchema
    });

    expect(slides).toHaveLength(10);
    expect(slides[0].outlineSlideId).toBe(outline.slides[0].id);
  });
});

describe('AI provider factory', () => {
  it('creates the mock provider for AI_PROVIDER=mock', () => {
    const provider = createAIProvider({
      AI_PROVIDER: 'mock',
      AI_BASE_URL: '',
      AI_API_KEY: '',
      AI_MODEL: ''
    });

    expect(provider).toBeInstanceOf(MockAIProvider);
  });

  it('creates the OpenAI-compatible provider from env config', () => {
    const provider = createAIProvider({
      AI_PROVIDER: 'openai-compatible',
      AI_BASE_URL: 'https://ai.example.test/v1',
      AI_API_KEY: 'key',
      AI_MODEL: 'model'
    });

    expect(provider).toBeInstanceOf(OpenAICompatibleProvider);
  });
});

describe('OpenAI-compatible AI provider', () => {
  it('retries invalid JSON schema responses before succeeding', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: '{}' } }] }))
      .mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: JSON.stringify(validOutline()) } }] })
      );
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://ai.example.test/v1',
      apiKey: 'key',
      model: 'model'
    });

    const outline = await provider.generateJson({
      systemPrompt: 'system',
      userPrompt: 'user',
      schemaName: 'Outline',
      schema: outlineSchema
    });

    expect(outline.title).toBe('真实 Provider 冒烟');
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(JSON.stringify(fetchMock.mock.calls[1]?.[1])).toContain(
      'Previous response did not match'
    );
  });

  it('does not retry HTTP provider errors', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue({
      ok: false,
      status: 500
    } as Response);
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://ai.example.test/v1',
      apiKey: 'key',
      model: 'model'
    });

    await expect(
      provider.generateJson({
        systemPrompt: 'system',
        userPrompt: 'user',
        schemaName: 'Outline',
        schema: outlineSchema
      })
    ).rejects.toThrow('AI provider failed with HTTP 500');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('normalizes numeric identifiers returned by compatible providers', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: '真实 Provider 冒烟',
                language: 'zh-CN',
                slides: [
                  {
                    id: 1,
                    title: '第一页',
                    purpose: '说明目标',
                    keyPoints: ['重点一', '重点二'],
                    layoutHint: 'title-body'
                  }
                ]
              })
            }
          }
        ]
      })
    );
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://ai.example.test/v1',
      apiKey: 'key',
      model: 'model'
    });

    const outline = await provider.generateJson({
      systemPrompt: 'system',
      userPrompt: 'user',
      schemaName: 'Outline',
      schema: outlineSchema
    });

    expect(outline.slides[0].id).toBe('1');
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('normalizes outline-array responses returned by compatible providers', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                title: 'AI PPT MVP 视觉评审汇报',
                language: 'zh-CN',
                page_count: 2,
                outline: [
                  {
                    slide_number: 1,
                    title: '封面',
                    content: ['项目名称', '汇报主题']
                  },
                  {
                    slide_number: 2,
                    title: '问题总结',
                    content: ['加载状态不明确', '模板字体偏小']
                  }
                ]
              })
            }
          }
        ]
      })
    );
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://ai.example.test/v1',
      apiKey: 'key',
      model: 'model'
    });

    const outline = await provider.generateJson({
      systemPrompt: 'system',
      userPrompt: 'user',
      schemaName: 'Outline',
      schema: outlineSchema
    });

    expect(outline.slides).toHaveLength(2);
    expect(outline.slides[0]).toMatchObject({
      id: '1',
      title: '封面',
      purpose: '封面',
      keyPoints: ['项目名称', '汇报主题'],
      layoutHint: 'title-body'
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('normalizes object-wrapped slide content returned by compatible providers', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      jsonResponse({
        choices: [
          {
            message: {
              content: JSON.stringify({
                slides: [
                  {
                    id: 1,
                    title: 'Market overview',
                    content: ['Demand rises', 'Supply chain improves', 'Policy support grows'],
                    visual: { type: 'image', keywords: 'EV market' },
                    notes: 'Explain the market context.',
                    layout: 'summary'
                  }
                ]
              })
            }
          }
        ]
      })
    );
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://ai.example.test/v1',
      apiKey: 'key',
      model: 'model'
    });

    const slides = await provider.generateJson({
      systemPrompt: 'system',
      userPrompt: 'user',
      schemaName: 'SlideContentList',
      schema: slideContentListSchema
    });

    expect(slides).toHaveLength(1);
    expect(slides[0]).toMatchObject({
      outlineSlideId: '1',
      title: 'Market overview',
      bodyPoints: ['Demand rises', 'Supply chain improves', 'Policy support grows'],
      visualSuggestion: { type: 'image', keywords: ['EV market'] },
      speakerNotes: 'Explain the market context.',
      layoutHint: 'summary'
    });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('fails clearly after three schema-invalid responses', async () => {
    const fetchMock = vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: '{}' } }] }))
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: 'not json' } }] }))
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: '{}' } }] }));
    const provider = new OpenAICompatibleProvider({
      baseUrl: 'https://ai.example.test/v1',
      apiKey: 'key',
      model: 'model'
    });

    await expect(
      provider.generateJson({
        systemPrompt: 'system',
        userPrompt: 'user',
        schemaName: 'Outline',
        schema: outlineSchema
      })
    ).rejects.toThrow('AI provider returned invalid Outline JSON after 3 attempts');
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});

function jsonResponse(payload: unknown) {
  return {
    ok: true,
    status: 200,
    json: async () => payload
  } as Response;
}

function validOutline() {
  return {
    title: '真实 Provider 冒烟',
    language: 'zh-CN',
    slides: [
      {
        id: 'slide_1',
        title: '第一页',
        purpose: '说明目标',
        keyPoints: ['重点一', '重点二'],
        layoutHint: 'title-body'
      }
    ]
  };
}
