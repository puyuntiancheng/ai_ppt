import type { AIProvider } from '@/lib/ai/provider';
import {
  slideContentListSchema,
  type Outline,
  type SlideContent
} from '@/lib/ai/schemas';
import type { Deck } from '@/lib/deck/schema';
import { buildDeck, type LayoutWarning } from '@/lib/layout/build-deck';
import { JOB_QUEUE_RULES } from '@/lib/queue/job-config';
import type { DeckTemplate } from '@/lib/templates';

export type GenerateDeckProcessorInput = {
  aiProvider: AIProvider;
  projectId: string;
  template: DeckTemplate;
  outline: Outline;
};

export type GenerateDeckProcessorResult = {
  deck: Deck;
  slideContent: SlideContent[];
  warnings: LayoutWarning[];
};

export async function generateDeckProcessor(
  input: GenerateDeckProcessorInput
): Promise<GenerateDeckProcessorResult> {
  const slideContent = await input.aiProvider.generateJson({
    systemPrompt:
      'Generate structured slide content. Return only one JSON array, not an object wrapper. Every item must include string outlineSlideId, title, bodyPoints, layoutHint, and optional subtitle, visualSuggestion, speakerNotes. bodyPoints must be an array of 3 to 6 strings. layoutHint must be one of title-body, summary, two-column, image-text, section, cover, quote, blank.',
    userPrompt: buildDeckPrompt(input.outline),
    schemaName: 'SlideContentList',
    schema: slideContentListSchema,
    temperature: 0.2,
    timeoutMs: JOB_QUEUE_RULES.GENERATE_DECK.timeoutMs
  });
  const result = buildDeck({
    projectId: input.projectId,
    title: input.outline.title,
    template: input.template,
    slides: slideContent
  });

  return {
    deck: result.deck,
    slideContent,
    warnings: result.warnings
  };
}

function buildDeckPrompt(outline: Outline) {
  return [
    'Create detailed slide content from this outline.',
    'Required top-level JSON shape:',
    '[{"outlineSlideId":"slide_1","title":"...","subtitle":"...","bodyPoints":["...","...","..."],"visualSuggestion":{"type":"none"},"speakerNotes":"...","layoutHint":"title-body"}]',
    'Use the same outlineSlideId values as the outline slide id values.',
    'Outline:',
    JSON.stringify(outline)
  ].join('\n');
}
