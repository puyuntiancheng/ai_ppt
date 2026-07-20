import { describe, expect, it } from 'vitest';
import { generationPlanSchema, type Outline, type PageSpec } from '@/lib/ai/schemas';
import { slideToPageSpec } from '@/lib/ai/page-spec';
import { MemoryStore } from '@/lib/runtime/memory-store';
import { buildSlide } from '@/lib/layout/build-deck';
import { generateSlideProcessor } from '@/worker/processors/generate-slide';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { getTemplateById } from '@/lib/templates';

describe('Quark PPT P0 generation plan', () => {
  it('validates generation plans and converts rendered slides back to PageSpec', () => {
    const outline = createOutline();
    const pageSpecs = createPageSpecs(outline);
    const parsed = generationPlanSchema.parse({
      templateId: 'business-report',
      outline,
      pageSpecs
    });
    const slide = buildSlide({
      projectId: 'project_1',
      template: getTemplateById('business-report'),
      pageSpec: parsed.pageSpecs[0]
    }).slide;

    expect(slideToPageSpec(slide)).toMatchObject({
      title: parsed.pageSpecs[0].title,
      layoutHint: parsed.pageSpecs[0].layoutHint,
      speakerNotes: parsed.pageSpecs[0].speakerNotes
    });
  });

  it('relayouts one slide while preserving notes, comments, identity, and user images', async () => {
    const spec = createPageSpecs(createOutline())[0];
    const built = buildSlide({
      projectId: 'project_1',
      template: getTemplateById('business-report'),
      pageSpec: { ...spec, layoutHint: 'image-text', visualSuggestion: { type: 'image' } }
    }).slide;
    const image = built.elements.find((element) => element.type === 'image');
    if (!image || image.type !== 'image') throw new Error('Expected image fixture');
    const currentSlide = {
      ...built,
      id: 'slide_keep',
      index: 2,
      notes: '人工备注',
      comments: [
        {
          id: 'comment_1',
          authorName: 'Reviewer',
          text: '保留批注',
          createdAt: '2026-07-17T00:00:00.000Z'
        }
      ],
      elements: built.elements.map((element) =>
        element.id === image.id
          ? { ...element, assetId: 'asset_user', src: 'data:image/png;base64,AA==' }
          : element
      )
    };

    const result = await generateSlideProcessor({
      aiProvider: new MockAIProvider(),
      projectId: 'project_1',
      template: getTemplateById('business-report'),
      currentSlide,
      currentPageSpec: spec,
      operation: 'relayout',
      targetLayout: 'image-text'
    });

    expect(result.slide).toMatchObject({
      id: 'slide_keep',
      index: 2,
      notes: '人工备注',
      comments: currentSlide.comments
    });
    expect(result.slide.elements).toContainEqual(
      expect.objectContaining({ type: 'image', assetId: 'asset_user' })
    );
  });

  it('persists outline, PageSpecs, and a revision-safe single-slide update in memory runtime', async () => {
    const store = new MemoryStore();
    const project = store.createProject({
      userId: 'user_1',
      title: 'P0 project',
      templateId: 'product-proposal'
    });
    const outline = createOutline();
    store.updateProjectOutline(project.id, 'user_1', outline, 'product-proposal');
    const deckJob = await store.createDeckJob({
      userId: 'user_1',
      payload: { projectId: project.id, templateId: 'product-proposal', outline }
    });
    const deckId = (deckJob.outputJson as { deckId: string }).deckId;
    const before = store.getDeck(deckId, 'user_1');
    if (!before) throw new Error('Expected generated deck');
    const manualDeck = {
      ...before,
      slides: before.slides.map((slide, index) =>
        index === 1 ? { ...slide, title: 'Manual title' } : slide
      )
    };
    const saved = store.patchDeck({
      deckId,
      userId: 'user_1',
      baseRevision: before.revision,
      deck: manualDeck
    });
    const manuallySaved = store.getDeck(deckId, 'user_1');
    if (!saved || !manuallySaved) throw new Error('Expected saved deck');

    const slideJob = await store.createSlideJob({
      userId: 'user_1',
      payload: {
        deckId,
        slideId: manuallySaved.slides[1].id,
        baseRevision: saved.revision,
        operation: 'relayout',
        targetLayout: 'summary'
      }
    });
    const after = store.getDeck(deckId, 'user_1');

    expect(store.getProject(project.id, 'user_1')).toMatchObject({
      templateId: 'product-proposal',
      outline
    });
    expect(slideJob.status).toBe('SUCCEEDED');
    expect(after?.revision).toBe(before.revision + 2);
    expect(after?.slides[1].layout).toBe('summary');
    expect(after?.slides[1].title).toBe('Manual title');
    expect(after?.slides[0]).toEqual(before.slides[0]);
  });
});

function createOutline(): Outline {
  return {
    title: 'P0 presentation',
    language: 'zh-CN',
    slides: Array.from({ length: 4 }, (_, index) => ({
      id: `outline_${index + 1}`,
      title: `Page ${index + 1}`,
      purpose: `Explain page ${index + 1}`,
      keyPoints: [`Point ${index + 1}.1`, `Point ${index + 1}.2`],
      layoutHint: index === 0 ? 'cover' : 'title-body'
    }))
  };
}

function createPageSpecs(outline: Outline): PageSpec[] {
  return outline.slides.map((slide) => ({
    outlineSlideId: slide.id,
    title: slide.title,
    bodyPoints: slide.keyPoints,
    visualSuggestion: { type: 'none' },
    speakerNotes: `Notes for ${slide.title}`,
    layoutHint: slide.layoutHint
  }));
}
