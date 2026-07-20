import type { PageSpec } from './schemas';
import type { Deck, Slide } from '@/lib/deck/schema';

export function slideToPageSpec(slide: Slide): PageSpec {
  const textElements = slide.elements.filter((element) => element.type === 'text');
  const bodyPoints = textElements
    .filter((element) => element.role !== 'title' && element.role !== 'subtitle')
    .flatMap((element) => element.text.split(/\r?\n/))
    .map((item) => item.trim())
    .filter(Boolean)
    .slice(0, 8);
  const subtitle = textElements.find((element) => element.role === 'subtitle')?.text;
  const image = slide.elements.find((element) => element.type === 'image');

  return {
    outlineSlideId: slide.id,
    title:
      slide.title ||
      textElements.find((element) => element.role === 'title')?.text ||
      'Slide',
    subtitle,
    bodyPoints,
    visualSuggestion: image
      ? { type: 'image', keywords: image.alt ? [image.alt] : undefined }
      : { type: 'none' },
    speakerNotes: slide.notes,
    layoutHint: slide.layout
  };
}

export function deckToPageSpecs(deck: Deck, current: PageSpec[] = []): PageSpec[] {
  return deck.slides.map((slide, index) => ({
    ...slideToPageSpec(slide),
    outlineSlideId: current[index]?.outlineSlideId ?? slide.id
  }));
}
