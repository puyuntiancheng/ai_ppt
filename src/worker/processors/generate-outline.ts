import type { AIProvider } from '@/lib/ai/provider';
import { outlineSchema, type Outline } from '@/lib/ai/schemas';
import { JOB_QUEUE_RULES } from '@/lib/queue/job-config';

export type GenerateOutlineProcessorInput = {
  aiProvider: AIProvider;
  topic: string;
  audience?: string;
  pageCount: number;
  tone?: string;
  language: 'zh-CN' | 'en-US';
  documentContext?: string;
};

export async function generateOutlineProcessor(
  input: GenerateOutlineProcessorInput
): Promise<Outline> {
  return input.aiProvider.generateJson({
    systemPrompt:
      'Generate a concise presentation outline. Return only one JSON object with fields: title, language, slides. slides must be an array. Every slide must include string id, title, purpose, keyPoints, and layoutHint. keyPoints must be an array of 2 to 5 strings. layoutHint must be one of title-body, summary, two-column, image-text, section, cover, quote, blank.',
    userPrompt: buildOutlinePrompt(input),
    schemaName: 'Outline',
    schema: outlineSchema,
    temperature: 0.2,
    timeoutMs: JOB_QUEUE_RULES.GENERATE_OUTLINE.timeoutMs
  });
}

export function buildOutlinePrompt(input: GenerateOutlineProcessorInput) {
  const lines = [
    `Topic: ${input.topic}`,
    `Language: ${input.language}`,
    `Target page count: ${input.pageCount}`,
    'Required JSON shape:',
    '{"title":"...","language":"zh-CN","slides":[{"id":"slide_1","title":"...","purpose":"...","keyPoints":["...","..."],"layoutHint":"title-body"}]}'
  ];

  if (input.audience) {
    lines.push(`Audience: ${input.audience}`);
  }

  if (input.tone) {
    lines.push(`Tone: ${input.tone}`);
  }

  if (input.documentContext) {
    lines.push(`Document context:\n${input.documentContext}`);
  }

  return lines.join('\n');
}
