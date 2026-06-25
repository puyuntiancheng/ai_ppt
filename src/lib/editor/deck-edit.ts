import {
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  type Deck,
  type DeckElement,
  type ImageElement,
  type ShapeElement,
  type Slide,
  type TextElement
} from '@/lib/deck/schema';
import { createId } from '@/lib/deck/utils';

export function updateSlideTitle(deck: Deck, slideId: string, title: string): Deck {
  return {
    ...deck,
    slides: deck.slides.map((slide) =>
      slide.id === slideId ? { ...slide, title } : slide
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
