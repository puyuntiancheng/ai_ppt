import { describe, expect, it } from 'vitest';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { slideContentListSchema } from '@/lib/ai/schemas';
import { buildDeck } from '@/lib/layout/build-deck';
import { getTemplateById } from '@/lib/templates';
import {
  addSlideAfter,
  deleteElement,
  deleteSlide,
  duplicateElement,
  duplicateSlide,
  moveSlide,
  moveSlideById,
  replaceElementWithImage,
  updateElementFrame,
  updateSlideTitle,
  updateTextElement,
  updateTextElementStyle
} from '@/lib/editor/deck-edit';

async function createDeck() {
  const provider = new MockAIProvider();
  const slideContent = await provider.generateJson({
    systemPrompt: '',
    userPrompt: '',
    schemaName: 'SlideContentList',
    schema: slideContentListSchema
  });

  return buildDeck({
    projectId: 'project_editor',
    title: '编辑器测试',
    template: getTemplateById('business-report'),
    slides: slideContent
  }).deck;
}

function sequentialIndexes(length: number) {
  return Array.from({ length }, (_, index) => index);
}

describe('deck editor helpers', () => {
  it('updates slide titles immutably', async () => {
    const deck = await createDeck();
    const updated = updateSlideTitle(deck, deck.slides[0].id, '新标题');

    expect(updated.slides[0].title).toBe('新标题');
    expect(deck.slides[0].title).not.toBe('新标题');
  });

  it('updates a text element immutably', async () => {
    const deck = await createDeck();
    const slide = deck.slides[0];
    const textElement = slide.elements.find((element) => element.type === 'text');

    expect(textElement).toBeTruthy();

    const updated = updateTextElement(deck, slide.id, textElement!.id, '更新后的文本');
    const updatedElement = updated.slides[0].elements.find(
      (element) => element.id === textElement!.id
    );

    expect(updatedElement?.type).toBe('text');
    expect(updatedElement && 'text' in updatedElement ? updatedElement.text : '').toBe(
      '更新后的文本'
    );
  });

  it('moves slides and reindexes them', async () => {
    const deck = await createDeck();
    const moved = moveSlide(deck, 0, 1);

    expect(moved.slides.map((slide) => slide.index)).toEqual(
      sequentialIndexes(deck.slides.length)
    );
    expect(moved.slides[1].id).toBe(deck.slides[0].id);
  });

  it('updates element frames and clamps them to slide bounds', async () => {
    const deck = await createDeck();
    const slide = deck.slides[0];
    const element = slide.elements[0];

    const updated = updateElementFrame(deck, slide.id, element.id, {
      x: 20,
      y: -1,
      w: 20,
      h: 0
    });
    const updatedElement = updated.slides[0].elements[0];

    expect(updatedElement.x + updatedElement.w).toBeLessThanOrEqual(13.333);
    expect(updatedElement.y).toBe(0);
    expect(updatedElement.h).toBe(0.1);
  });

  it('updates text style without changing non-target elements', async () => {
    const deck = await createDeck();
    const slide = deck.slides[0];
    const textElement = slide.elements.find((element) => element.type === 'text');

    expect(textElement).toBeTruthy();

    const updated = updateTextElementStyle(deck, slide.id, textElement!.id, {
      fontSize: 24,
      color: '#123456',
      bold: true,
      align: 'center'
    });
    const updatedElement = updated.slides[0].elements.find(
      (element) => element.id === textElement!.id
    );

    expect(updatedElement?.type).toBe('text');
    expect(updatedElement && 'fontSize' in updatedElement ? updatedElement.fontSize : 0).toBe(24);
    expect(updatedElement && 'color' in updatedElement ? updatedElement.color : '').toBe(
      '#123456'
    );
    expect(updatedElement && 'bold' in updatedElement ? updatedElement.bold : false).toBe(true);
    expect(updatedElement && 'align' in updatedElement ? updatedElement.align : '').toBe('center');
  });

  it('duplicates and deletes elements', async () => {
    const deck = await createDeck();
    const slide = deck.slides[0];
    const source = slide.elements[0];
    const duplicated = duplicateElement(deck, slide.id, source.id);

    expect(duplicated.elementId).toBeTruthy();
    expect(duplicated.deck.slides[0].elements).toHaveLength(slide.elements.length + 1);
    expect(duplicated.elementId).not.toBe(source.id);

    const deleted = deleteElement(
      duplicated.deck,
      slide.id,
      duplicated.elementId as string
    );

    expect(deleted.slides[0].elements).toHaveLength(slide.elements.length);
  });

  it('replaces a selected element with an uploaded image', async () => {
    const deck = await createDeck();
    const slide = deck.slides[0];
    const source = slide.elements[0];
    const updated = replaceElementWithImage(deck, slide.id, source.id, {
      assetId: 'asset_image_1',
      src: 'data:image/png;base64,iVBORw0KGgo=',
      alt: 'uploaded.png',
      fit: 'contain'
    });
    const replaced = updated.slides[0].elements.find(
      (element) => element.id === source.id
    );

    expect(replaced?.type).toBe('image');
    expect(replaced && 'assetId' in replaced ? replaced.assetId : '').toBe(
      'asset_image_1'
    );
    expect(replaced?.x).toBe(source.x);
    expect(replaced?.y).toBe(source.y);
    expect(replaced?.zIndex).toBe(source.zIndex);
  });

  it('moves slides by id and ignores out-of-range moves', async () => {
    const deck = await createDeck();
    const firstSlideId = deck.slides[0].id;
    const movedDown = moveSlideById(deck, firstSlideId, 'down');
    const movedUp = moveSlideById(movedDown, firstSlideId, 'up');
    const unchanged = moveSlideById(movedUp, firstSlideId, 'up');

    expect(movedDown.slides[1].id).toBe(firstSlideId);
    expect(movedUp.slides[0].id).toBe(firstSlideId);
    expect(unchanged).toBe(movedUp);
  });

  it('adds, duplicates, and deletes slides while preserving sequential indexes', async () => {
    const deck = await createDeck();
    const added = addSlideAfter(deck, deck.slides[0].id);
    const duplicated = duplicateSlide(added.deck, added.slideId);
    const deleted = deleteSlide(duplicated.deck, added.slideId);

    expect(added.deck.slides).toHaveLength(deck.slides.length + 1);
    expect(added.deck.slides.map((slide) => slide.index)).toEqual(
      sequentialIndexes(deck.slides.length + 1)
    );
    expect(added.deck.slides[1].id).toBe(added.slideId);
    expect(added.deck.slides[1].elements.some((element) => element.type === 'text')).toBe(true);

    expect(duplicated.slideId).toBeTruthy();
    expect(duplicated.deck.slides).toHaveLength(deck.slides.length + 2);
    expect(duplicated.deck.slides.map((slide) => slide.index)).toEqual(
      sequentialIndexes(deck.slides.length + 2)
    );
    expect(duplicated.deck.slides[2].id).not.toBe(added.deck.slides[1].id);
    expect(duplicated.deck.slides[2].elements[0].id).not.toBe(
      added.deck.slides[1].elements[0].id
    );

    expect(deleted.nextSlideId).toBe(duplicated.slideId);
    expect(deleted.deck.slides).toHaveLength(deck.slides.length + 1);
    expect(deleted.deck.slides.map((slide) => slide.index)).toEqual(
      sequentialIndexes(deck.slides.length + 1)
    );
  });

  it('keeps one slide when deleting the final remaining slide', async () => {
    const deck = await createDeck();
    const singleSlideDeck = { ...deck, slides: [deck.slides[0]] };
    const result = deleteSlide(singleSlideDeck, deck.slides[0].id);

    expect(result.deck).toBe(singleSlideDeck);
    expect(result.nextSlideId).toBe(deck.slides[0].id);
  });
});
