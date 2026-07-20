import {
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  type Deck,
  type DeckElement,
  type ImageElement,
  type ShapeElement,
  type Slide,
  type SlideComment,
  type TextElement
} from '@/lib/deck/schema';
import { createId } from '@/lib/deck/utils';
import type { DeckTemplate, LayoutSlot } from '@/lib/templates';

export function applyDeckTemplate(
  deck: Deck,
  template: DeckTemplate,
  artworkSrc?: string
): Deck {
  return {
    ...deck,
    theme: template.theme,
    slides: deck.slides.map((slide) => {
      const layoutDefinition =
        template.layouts[slide.layout] ?? template.layouts['title-body'];

      if (!layoutDefinition) {
        return slide;
      }

      const slots = layoutDefinition.slots;
      const slotIndexes = new Map<LayoutSlot['role'], number>();
      const takeSlot = (role: LayoutSlot['role']) => {
        const matchingSlots = slots.filter((slot) => slot.role === role);
        const index = slotIndexes.get(role) ?? 0;

        slotIndexes.set(role, index + 1);
        return matchingSlots[index];
      };
      const contentElements = slide.elements
        .filter((element) => !isTemplateDecoration(element) && !isTemplateArtwork(element))
        .map((element) => {
          if (element.type === 'text') {
            const slotRole = textRoleToSlotRole(element.role);
            const slot = slotRole ? takeSlot(slotRole) : undefined;
            const themedColor =
              element.role === 'title' || element.role === 'subtitle'
                ? template.theme.titleColor
                : template.theme.bodyColor;

            return {
              ...element,
              ...(slot ? frameFromSlot(slot) : {}),
              fontSize: slot?.fontSize ?? element.fontSize,
              fontFamily: template.theme.fontFamily,
              color: slot?.color ?? themedColor,
              bold:
                slot?.bold ?? (element.role === 'title' ? true : element.bold),
              align: slot?.align ?? element.align
            };
          }

          if (element.type === 'image') {
            const slot = takeSlot('image');
            return slot ? { ...element, ...frameFromSlot(slot) } : element;
          }

          return {
            ...element,
            fill:
              element.fill === deck.theme.primaryColor
                ? template.theme.primaryColor
                : element.fill,
            stroke:
              element.stroke === deck.theme.primaryColor
                ? template.theme.primaryColor
                : element.stroke
          };
        });
      const decorations = slots
        .filter((slot) => slot.role === 'decoration')
        .map((slot) => createTemplateDecoration(slot, template.theme.primaryColor));
      const artworkSlot = slots.find(
        (slot) => slot.role === 'image' && slot.useArtwork
      );

      if (
        artworkSlot &&
        template.artwork &&
        !contentElements.some((element) => element.type === 'image')
      ) {
        contentElements.push({
          id: createId('image'),
          type: 'image',
          assetId: `template-artwork:${template.id}`,
          src: artworkSrc ?? template.artwork.path,
          alt: template.artwork.alt,
          fit: 'cover',
          ...frameFromSlot(artworkSlot),
          zIndex: Math.max(1, ...contentElements.map((element) => element.zIndex)) + 1
        });
      }

      return {
        ...slide,
        background:
          layoutDefinition.background ?? {
            type: 'solid' as const,
            color: template.theme.backgroundColor
          },
        elements: [...decorations, ...contentElements]
      };
    })
  };
}

function isTemplateDecoration(element: DeckElement) {
  return element.type === 'shape' && element.zIndex === 0;
}

function isTemplateArtwork(element: DeckElement) {
  return element.type === 'image' && element.assetId.startsWith('template-artwork:');
}

function textRoleToSlotRole(role: TextElement['role']): LayoutSlot['role'] | null {
  if (role === 'title' || role === 'subtitle' || role === 'body' || role === 'footer') {
    return role;
  }
  if (role === 'caption') {
    return 'chart';
  }

  return null;
}

function frameFromSlot(slot: LayoutSlot) {
  return {
    x: slot.x,
    y: slot.y,
    w: slot.w,
    h: slot.h
  };
}

function createTemplateDecoration(slot: LayoutSlot, primaryColor: string): ShapeElement {
  return {
    id: createId('shape'),
    type: 'shape',
    shape: slot.decoration?.shape ?? 'rect',
    ...frameFromSlot(slot),
    fill: slot.decoration?.fill ?? primaryColor,
    stroke: slot.decoration?.stroke,
    strokeWidth: slot.decoration?.strokeWidth,
    radius: slot.decoration?.radius,
    opacity: slot.decoration?.opacity,
    zIndex: 0
  };
}

export function updateSlideTitle(deck: Deck, slideId: string, title: string): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      slide.id === slideId ? { ...slide, title } : slide
    )
  };
}

export function updateSlideNotes(deck: Deck, slideId: string, notes: string): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      slide.id === slideId ? { ...slide, notes } : slide
    )
  };
}

export function addSlideComment(
  deck: Deck,
  slideId: string,
  input: Pick<SlideComment, 'authorId' | 'authorName' | 'text'> & { createdAt?: string }
): { deck: Deck; commentId: string | null } {
  const text = input.text.trim();
  if (!text) {
    return { deck, commentId: null };
  }

  const comment: SlideComment = {
    id: createId('comment'),
    authorId: input.authorId,
    authorName: input.authorName.trim() || '匿名用户',
    text,
    createdAt: input.createdAt ?? new Date().toISOString()
  };

  return {
    deck: {
      ...deck,
      slides: deck.slides.map((slide) =>
        slide.id === slideId
          ? { ...slide, comments: [...(slide.comments ?? []), comment] }
          : slide
      )
    },
    commentId: comment.id
  };
}

export function setSlideCommentResolved(
  deck: Deck,
  slideId: string,
  commentId: string,
  resolved: boolean,
  resolvedAt = new Date().toISOString()
): Deck {
  return updateSlideComment(deck, slideId, commentId, (comment) => ({
    ...comment,
    resolvedAt: resolved ? resolvedAt : undefined
  }));
}

export function deleteSlideComment(deck: Deck, slideId: string, commentId: string): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      slide.id === slideId
        ? { ...slide, comments: (slide.comments ?? []).filter((comment) => comment.id !== commentId) }
        : slide
    )
  };
}

export function updateTextElement(
  deck: Deck,
  slideId: string,
  elementId: string,
  text: string
): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => {
      if (slide.id !== slideId) {
        return slide;
      }

      return {
        ...slide,
        elements: slide.elements.map((element) =>
          element.id === elementId && element.type === 'text'
            ? { ...element, text }
            : element
        )
      };
    })
  };
}

export type ElementFramePatch = Partial<{
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  opacity: number;
}>;

export type TextStylePatch = Partial<
  Pick<
    TextElement,
    | 'fontSize'
    | 'fontFamily'
    | 'color'
    | 'bold'
    | 'italic'
    | 'align'
    | 'verticalAlign'
    | 'lineHeight'
    | 'bullet'
  >
>;

export type ShapeStylePatch = Partial<
  Pick<ShapeElement, 'shape' | 'fill' | 'stroke' | 'strokeWidth' | 'radius'>
>;

export type ImagePatch = Partial<
  Pick<ImageElement, 'assetId' | 'src' | 'alt' | 'fit' | 'crop'>
>;

export function updateElementFrame(
  deck: Deck,
  slideId: string,
  elementId: string,
  patch: ElementFramePatch
): Deck {
  return updateElement(deck, slideId, elementId, (element) => {
    const next = {
      ...element,
      ...patch
    };

    return clampElementFrame(next);
  });
}

export function updateTextElementStyle(
  deck: Deck,
  slideId: string,
  elementId: string,
  patch: TextStylePatch
): Deck {
  return updateElement(deck, slideId, elementId, (element) =>
    element.type === 'text' ? { ...element, ...patch } : element
  );
}

export function updateShapeElementStyle(
  deck: Deck,
  slideId: string,
  elementId: string,
  patch: ShapeStylePatch
): Deck {
  return updateElement(deck, slideId, elementId, (element) =>
    element.type === 'shape' ? { ...element, ...patch } : element
  );
}

export function updateImageElement(
  deck: Deck,
  slideId: string,
  elementId: string,
  patch: ImagePatch
): Deck {
  return updateElement(deck, slideId, elementId, (element) =>
    element.type === 'image' ? { ...element, ...patch } : element
  );
}

export function replaceElementWithImage(
  deck: Deck,
  slideId: string,
  elementId: string,
  image: {
    assetId: string;
    src: string;
    alt?: string;
    fit?: ImageElement['fit'];
  }
): Deck {
  return updateElement(deck, slideId, elementId, (element) => ({
    id: element.id,
    type: 'image',
    assetId: image.assetId,
    src: image.src,
    alt: image.alt,
    fit: image.fit ?? (element.type === 'image' ? element.fit : 'cover'),
    x: element.x,
    y: element.y,
    w: element.w,
    h: element.h,
    rotation: element.rotation,
    opacity: element.opacity,
    zIndex: element.zIndex,
    locked: element.locked
  }));
}

export function deleteElement(deck: Deck, slideId: string, elementId: string): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      slide.id === slideId
        ? {
            ...slide,
            elements: slide.elements.filter((element) => element.id !== elementId)
          }
        : slide
    )
  };
}

export function duplicateElement(
  deck: Deck,
  slideId: string,
  elementId: string
): { deck: Deck; elementId: string | null } {
  const slide = deck.slides.find((item) => item.id === slideId);
  const source = slide?.elements.find((element) => element.id === elementId);

  if (!slide || !source) {
    return { deck, elementId: null };
  }

  const maxZIndex = Math.max(...slide.elements.map((element) => element.zIndex), 0);
  const duplicated = clampElementFrame({
    ...source,
    id: createId(source.type),
    x: source.x + 0.2,
    y: source.y + 0.2,
    zIndex: maxZIndex + 1
  });

  return {
    deck: {
      ...deck,
      slides: deck.slides.map((item) =>
        item.id === slideId
          ? { ...item, elements: [...item.elements, duplicated] }
          : item
      )
    },
    elementId: duplicated.id
  };
}

export function moveSlide(deck: Deck, fromIndex: number, toIndex: number): Deck {
  if (fromIndex === toIndex || toIndex < 0 || toIndex >= deck.slides.length) {
    return deck;
  }

  const slides = [...deck.slides];
  const [slide] = slides.splice(fromIndex, 1);

  if (!slide) {
    return deck;
  }

  slides.splice(toIndex, 0, slide);

  return {
    ...deck,
    slides: slides.map((item, index) => ({ ...item, index }))
  };
}

export function moveSlideById(
  deck: Deck,
  slideId: string,
  direction: 'up' | 'down'
): Deck {
  const fromIndex = deck.slides.findIndex((slide) => slide.id === slideId);
  const delta = direction === 'up' ? -1 : 1;

  if (fromIndex < 0) {
    return deck;
  }

  return moveSlide(deck, fromIndex, fromIndex + delta);
}

export function addSlideAfter(
  deck: Deck,
  afterSlideId?: string | null
): { deck: Deck; slideId: string } {
  const insertIndex =
    afterSlideId === undefined || afterSlideId === null
      ? deck.slides.length
      : deck.slides.findIndex((slide) => slide.id === afterSlideId) + 1;
  const safeIndex = insertIndex <= 0 ? deck.slides.length : insertIndex;
  const slide = createBlankSlide(deck, safeIndex);
  const slides = [...deck.slides];

  slides.splice(safeIndex, 0, slide);

  return {
    deck: {
      ...deck,
      slides: reindexSlides(slides)
    },
    slideId: slide.id
  };
}

export function duplicateSlide(
  deck: Deck,
  slideId: string
): { deck: Deck; slideId: string | null } {
  const sourceIndex = deck.slides.findIndex((slide) => slide.id === slideId);

  if (sourceIndex < 0) {
    return { deck, slideId: null };
  }

  const source = deck.slides[sourceIndex];
  const duplicated: Slide = {
    ...source,
    id: createId('slide'),
    index: sourceIndex + 1,
    title: `${source.title ?? '未命名'} 副本`,
    comments: [],
    elements: source.elements.map((element) => ({
      ...element,
      id: createId(element.type)
    }))
  };
  const slides = [...deck.slides];

  slides.splice(sourceIndex + 1, 0, duplicated);

  return {
    deck: {
      ...deck,
      slides: reindexSlides(slides)
    },
    slideId: duplicated.id
  };
}

function updateSlideComment(
  deck: Deck,
  slideId: string,
  commentId: string,
  updater: (comment: SlideComment) => SlideComment
): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      slide.id === slideId
        ? {
            ...slide,
            comments: (slide.comments ?? []).map((comment) =>
              comment.id === commentId ? updater(comment) : comment
            )
          }
        : slide
    )
  };
}

export function deleteSlide(
  deck: Deck,
  slideId: string
): { deck: Deck; nextSlideId: string | null } {
  if (deck.slides.length <= 1) {
    return { deck, nextSlideId: deck.slides[0]?.id ?? null };
  }

  const deletedIndex = deck.slides.findIndex((slide) => slide.id === slideId);

  if (deletedIndex < 0) {
    return { deck, nextSlideId: deck.slides[0]?.id ?? null };
  }

  const slides = deck.slides.filter((slide) => slide.id !== slideId);
  const nextSlide = slides[Math.min(deletedIndex, slides.length - 1)] ?? slides[0] ?? null;

  return {
    deck: {
      ...deck,
      slides: reindexSlides(slides)
    },
    nextSlideId: nextSlide?.id ?? null
  };
}

function updateElement(
  deck: Deck,
  slideId: string,
  elementId: string,
  updater: (element: DeckElement) => DeckElement
): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) => {
      if (slide.id !== slideId) {
        return slide;
      }

      return {
        ...slide,
        elements: slide.elements.map((element) =>
          element.id === elementId ? updater(element) : element
        )
      };
    })
  };
}

function createBlankSlide(deck: Deck, index: number): Slide {
  const titleId = createId('text');
  const bodyId = createId('text');

  return {
    id: createId('slide'),
    index,
    title: `新页面 ${index + 1}`,
    layout: 'blank',
    background: { type: 'solid', color: deck.theme.backgroundColor },
    elements: [
      {
        id: titleId,
        type: 'text',
        role: 'title',
        text: '新页面标题',
        x: 0.8,
        y: 0.7,
        w: SLIDE_WIDTH_IN - 1.6,
        h: 0.8,
        fontSize: 30,
        fontFamily: deck.theme.fontFamily,
        color: deck.theme.titleColor,
        bold: true,
        align: 'left',
        zIndex: 1
      },
      {
        id: bodyId,
        type: 'text',
        role: 'body',
        text: '补充要点或粘贴内容',
        x: 0.9,
        y: 1.8,
        w: SLIDE_WIDTH_IN - 1.8,
        h: SLIDE_HEIGHT_IN - 2.6,
        fontSize: 18,
        fontFamily: deck.theme.fontFamily,
        color: deck.theme.bodyColor,
        align: 'left',
        lineHeight: 1.25,
        zIndex: 2
      }
    ]
  };
}

function reindexSlides(slides: Slide[]) {
  return slides.map((slide, index) => ({ ...slide, index }));
}

function clampElementFrame<T extends DeckElement>(element: T): T {
  const w = clampPositive(element.w, 0.1, SLIDE_WIDTH_IN);
  const h = clampPositive(element.h, 0.1, SLIDE_HEIGHT_IN);
  const x = clampNumber(element.x, 0, SLIDE_WIDTH_IN - w);
  const y = clampNumber(element.y, 0, SLIDE_HEIGHT_IN - h);

  return {
    ...element,
    x: roundFrameValue(x),
    y: roundFrameValue(y),
    w: roundFrameValue(w),
    h: roundFrameValue(h),
    rotation: element.rotation === undefined ? undefined : roundFrameValue(element.rotation),
    opacity:
      element.opacity === undefined
        ? undefined
        : roundFrameValue(clampNumber(element.opacity, 0, 1))
  };
}

function clampPositive(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) {
    return min;
  }

  return clampNumber(value, min, max);
}

function clampNumber(value: number, min: number, max: number) {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.min(Math.max(value, min), max);
}

function roundFrameValue(value: number) {
  return Math.round(value * 1000) / 1000;
}
