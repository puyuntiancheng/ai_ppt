import type { AIProvider } from '@/lib/ai/provider';
import { slideContentListSchema, type PageSpec } from '@/lib/ai/schemas';
import type { ImageElement, Slide, SlideLayout } from '@/lib/deck/schema';
import { buildSlide, type LayoutWarning } from '@/lib/layout/build-deck';
import { JOB_QUEUE_RULES } from '@/lib/queue/job-config';
import type { DeckTemplate } from '@/lib/templates';

export type SlideAiOperation = 'rewrite' | 'shorten' | 'expand' | 'relayout';

export type GenerateSlideProcessorInput = {
  aiProvider: AIProvider;
  projectId: string;
  template: DeckTemplate;
  currentSlide: Slide;
  currentPageSpec: PageSpec;
  operation: SlideAiOperation;
  instruction?: string;
  targetLayout?: SlideLayout;
};

export type GenerateSlideProcessorResult = {
  slide: Slide;
  pageSpec: PageSpec;
  warnings: LayoutWarning[];
};

export async function generateSlideProcessor(
  input: GenerateSlideProcessorInput
): Promise<GenerateSlideProcessorResult> {
  const pageSpec =
    input.operation === 'relayout'
      ? { ...input.currentPageSpec, layoutHint: input.targetLayout ?? input.currentSlide.layout }
      : await generatePageSpec(input);
  const normalizedSpec = {
    ...pageSpec,
    speakerNotes: input.currentSlide.notes
  };
  const built = buildSlide({
    projectId: input.projectId,
    template: input.template,
    pageSpec: normalizedSpec
  });

  return {
    pageSpec: normalizedSpec,
    slide: preserveSlideState(input.currentSlide, built.slide),
    warnings: built.warnings
  };
}

async function generatePageSpec(input: GenerateSlideProcessorInput) {
  const generated = await input.aiProvider.generateJson({
    systemPrompt:
      'Rewrite exactly one presentation page. Return one JSON array containing one item with outlineSlideId, title, bodyPoints, layoutHint, optional subtitle and visualSuggestion. Preserve factual meaning and do not add unsupported claims.',
    userPrompt: buildSlidePrompt(input),
    schemaName: 'SlideContentList',
    schema: slideContentListSchema,
    temperature: 0.2,
    timeoutMs: JOB_QUEUE_RULES.GENERATE_SLIDE.timeoutMs
  });

  return {
    ...generated[0],
    outlineSlideId: input.currentPageSpec.outlineSlideId,
    layoutHint: generated[0].layoutHint ?? input.currentPageSpec.layoutHint
  };
}

function buildSlidePrompt(input: GenerateSlideProcessorInput) {
  const action = {
    rewrite: 'Rewrite the page for clarity while keeping its intent.',
    shorten: 'Shorten the page and keep only the most important points.',
    expand: 'Expand the page with useful detail while keeping at most 8 body points.',
    relayout: 'Keep the content unchanged.'
  }[input.operation];
  const outline = {
    title: input.currentPageSpec.title,
    language: 'zh-CN',
    slides: [
      {
        id: input.currentPageSpec.outlineSlideId,
        title: input.currentPageSpec.title,
        purpose: action,
        keyPoints: input.currentPageSpec.bodyPoints.length > 0
          ? input.currentPageSpec.bodyPoints.slice(0, 5)
          : ['Keep the page concise', 'Preserve the original meaning'],
        layoutHint: input.currentPageSpec.layoutHint
      }
    ]
  };

  return [
    action,
    input.instruction ? `Additional instruction: ${input.instruction}` : '',
    'Use the same outlineSlideId.',
    'Outline:',
    JSON.stringify(outline)
  ].filter(Boolean).join('\n');
}

function preserveSlideState(current: Slide, generated: Slide): Slide {
  const reusableImage = current.elements.find(
    (element): element is ImageElement =>
      element.type === 'image' &&
      !element.assetId.startsWith('template-artwork:') &&
      element.assetId !== 'placeholder-image'
  );
  const generatedImage = generated.elements.find(
    (element): element is ImageElement => element.type === 'image'
  );
  const elements = reusableImage && generatedImage
    ? generated.elements.map((element) =>
        element.id === generatedImage.id
          ? {
              ...element,
              assetId: reusableImage.assetId,
              src: reusableImage.src,
              alt: reusableImage.alt,
              fit: reusableImage.fit
            }
          : element
      )
    : generated.elements;

  return {
    ...generated,
    id: current.id,
    index: current.index,
    notes: current.notes,
    comments: current.comments,
    elements
  };
}
