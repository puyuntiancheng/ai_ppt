import {
  PX_PER_INCH,
  type Deck,
  type DeckElement,
  type Slide
} from './schema';

export function inchToPx(value: number, zoom: number) {
  return value * PX_PER_INCH * zoom;
}

export function pxToInch(value: number, zoom: number) {
  return roundInch(value / PX_PER_INCH / zoom);
}

export function roundInch(value: number) {
  return Math.round(value * 1000) / 1000;
}

export function sortElementsByZIndex(elements: DeckElement[]) {
  return [...elements].sort((a, b) => a.zIndex - b.zIndex);
}

export function reindexSlides(slides: Slide[]) {
  return slides.map((slide, index) => ({ ...slide, index }));
}

export function injectDeckRevision(deck: Deck, revision: number): Deck {
  return {
    ...deck,
    revision,
    updatedAt: new Date().toISOString()
  };
}

export function createId(prefix: string) {
  const random =
    globalThis.crypto && 'randomUUID' in globalThis.crypto
      ? globalThis.crypto.randomUUID()
      : Math.random().toString(36).slice(2);

  return `${prefix}_${random}`;
}
