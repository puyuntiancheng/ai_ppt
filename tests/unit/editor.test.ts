import { describe, expect, it } from 'vitest';
import { MockAIProvider } from '@/lib/ai/mock-provider';
import { slideContentListSchema } from '@/lib/ai/schemas';
import { buildDeck } from '@/lib/layout/build-deck';
import { getTemplateById } from '@/lib/templates';
import {
  addSlideComment,
  addSlideAfter,
  applyDeckTemplate,
  deleteSlideComment,
  deleteElement,
  deleteSlide,
  duplicateElement,
  duplicateSlide,
  moveSlide,
  moveSlideById,
  replaceElementWithImage,
  setSlideCommentResolved,
  updateElementFrame,
  updateSlideTitle,
  updateSlideNotes,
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

  it('updates speaker notes immutably', async () => {
    const deck = await createDeck();
    const slide = deck.slides[0];
    const updated = updateSlideNotes(deck, slide.id, '强调本页结论，停顿两秒。');

    expect(updated.slides[0].notes).toBe('强调本页结论，停顿两秒。');
    expect(deck.slides[0].notes).not.toBe(updated.slides[0].notes);
  });

  it('adds, resolves, restores, and deletes slide comments', async () => {
    const deck = await createDeck();
    const slide = deck.slides[0];
    const createdAt = '2026-07-13T10:00:00.000Z';
    const added = addSlideComment(deck, slide.id, {
      authorId: 'user_1',
      authorName: '王明',
      text: '  请补充数据来源。  ',
      createdAt
    });

    expect(added.commentId).toBeTruthy();
    expect(added.deck.slides[0].comments).toEqual([
      expect.objectContaining({
        id: added.commentId,
        authorId: 'user_1',
        authorName: '王明',
        text: '请补充数据来源。',
        createdAt
      })
    ]);

    const resolvedAt = '2026-07-13T11:00:00.000Z';
    const resolved = setSlideCommentResolved(
      added.deck,
      slide.id,
      added.commentId as string,
      true,
      resolvedAt
    );
    expect(resolved.slides[0].comments?.[0].resolvedAt).toBe(resolvedAt);

    const restored = setSlideCommentResolved(
      resolved,
      slide.id,
      added.commentId as string,
      false
    );
    expect(restored.slides[0].comments?.[0].resolvedAt).toBeUndefined();

    const deleted = deleteSlideComment(restored, slide.id, added.commentId as string);
    expect(deleted.slides[0].comments).toEqual([]);
    expect(deck.slides[0].comments).toBeUndefined();
  });

  it('ignores blank comments', async () => {
    const deck = await createDeck();
    const result = addSlideComment(deck, deck.slides[0].id, {
      authorName: '匿名用户',
      text: '   '
    });

    expect(result.deck).toBe(deck);
    expect(result.commentId).toBeNull();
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
    const withMetadata = addSlideComment(
      updateSlideNotes(deck, deck.slides[0].id, '保留的备注'),
      deck.slides[0].id,
      { authorName: '审核人', text: '不应复制的批注' }
    ).deck;
    const added = addSlideAfter(withMetadata, withMetadata.slides[0].id);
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

    const duplicatedSource = duplicateSlide(withMetadata, withMetadata.slides[0].id);
    expect(duplicatedSource.deck.slides[1].notes).toBe('保留的备注');
    expect(duplicatedSource.deck.slides[1].comments).toEqual([]);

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

  it('switches the deck template while preserving editable content and metadata', async () => {
    const deck = await createDeck();
    const sourceSlide = deck.slides[0];
    const titleElement = sourceSlide.elements.find(
      (element) => element.type === 'text' && element.role === 'title'
    );
    const withMetadata = addSlideComment(
      updateSlideNotes(deck, sourceSlide.id, '保留演讲者备注'),
      sourceSlide.id,
      { authorName: '审核人', text: '保留页面批注' }
    ).deck;
    const template = getTemplateById('education-course');
    const coverLayout = template.layouts.cover!;
    const artworkSrc = 'data:image/png;base64,new-template-artwork';
    const switched = applyDeckTemplate(withMetadata, template, artworkSrc);
    const switchedSlide = switched.slides[0];
    const switchedTitle = switchedSlide.elements.find(
      (element) => element.type === 'text' && element.role === 'title'
    );
    const titleSlot = coverLayout.slots.find((slot) => slot.role === 'title');
    const decorationCount = coverLayout.slots.filter(
      (slot) => slot.role === 'decoration'
    ).length;
    const artwork = switchedSlide.elements.find(
      (element) => element.type === 'image' && element.assetId === 'template-artwork:education-course'
    );

    expect(switched.theme).toEqual(template.theme);
    expect(switchedSlide.background).toEqual(coverLayout.background);
    expect(switchedTitle && 'text' in switchedTitle ? switchedTitle.text : '').toBe(
      titleElement && 'text' in titleElement ? titleElement.text : ''
    );
    expect(switchedTitle).toMatchObject({
      x: titleSlot?.x,
      y: titleSlot?.y,
      w: titleSlot?.w,
      h: titleSlot?.h,
      color: template.theme.titleColor,
      fontFamily: template.theme.fontFamily
    });
    expect(
      switchedSlide.elements.filter((element) => element.type === 'shape' && element.zIndex === 0)
    ).toHaveLength(decorationCount);
    expect(artwork).toMatchObject({ src: artworkSrc, alt: template.artwork?.alt });
    expect(switchedSlide.notes).toBe('保留演讲者备注');
    expect(switchedSlide.comments?.[0].text).toBe('保留页面批注');
    expect(deck.theme.id).toBe('business-report');
  });

  it('keeps user-uploaded images when switching templates', async () => {
    const deck = await createDeck();
    const slide = deck.slides.find((item) =>
      item.elements.some((element) => element.type === 'image')
    );
    const image = slide?.elements.find((element) => element.type === 'image');

    expect(slide).toBeTruthy();
    expect(image).toBeTruthy();

    const uploaded = replaceElementWithImage(deck, slide!.id, image!.id, {
      assetId: 'asset_uploaded_chart',
      src: 'data:image/png;base64,user-upload',
      alt: '用户上传图表',
      fit: 'contain'
    });
    const switched = applyDeckTemplate(
      uploaded,
      getTemplateById('product-proposal'),
      'data:image/png;base64,product-artwork'
    );
    const preserved = switched.slides
      .find((item) => item.id === slide!.id)
      ?.elements.find(
        (element) => element.type === 'image' && element.assetId === 'asset_uploaded_chart'
      );

    expect(preserved).toMatchObject({
      src: 'data:image/png;base64,user-upload',
      alt: '用户上传图表',
      fit: 'contain'
    });
  });
});
