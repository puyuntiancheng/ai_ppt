import pptxgen from 'pptxgenjs';
import type { Deck, DeckElement, ShapeElement } from '@/lib/deck/schema';
import { sortElementsByZIndex } from '@/lib/deck/utils';
import { formatTextElementContent } from '@/lib/deck/text';

export async function exportPptx(deck: Deck): Promise<Buffer> {
  const pptx = new pptxgen();
  pptx.defineLayout({
    name: 'AI_PPT_WIDE',
    width: deck.size.width,
    height: deck.size.height
  });
  pptx.layout = 'AI_PPT_WIDE';
  pptx.author = 'AI PPT';
  pptx.subject = deck.title;
  pptx.title = deck.title;
  pptx.company = 'AI PPT';

  for (const slideData of deck.slides) {
    const slide = pptx.addSlide();

    if (slideData.background.type === 'solid') {
      slide.background = { color: normalizeColor(slideData.background.color) };
    }

    for (const element of sortElementsByZIndex(slideData.elements)) {
      addElementToSlide(slide, element);
    }

    if (slideData.notes) {
      slide.addNotes(slideData.notes);
    }
  }

  const output = await pptx.write({ outputType: 'nodebuffer' });

  if (Buffer.isBuffer(output)) {
    return output;
  }

  if (output instanceof Uint8Array) {
    return Buffer.from(output);
  }

  if (output instanceof ArrayBuffer) {
    return Buffer.from(output);
  }

  throw new Error('Unsupported PPTX output type');
}

function addElementToSlide(
  slide: ReturnType<pptxgen['addSlide']>,
  element: DeckElement
) {
  if (element.type === 'text') {
    slide.addText(formatTextElementContent(element), {
      x: element.x,
      y: element.y,
      w: element.w,
      h: element.h,
      fontFace: element.fontFamily,
      fontSize: element.fontSize,
      color: normalizeColor(element.color),
      bold: element.bold,
      italic: element.italic,
      align: element.align,
      valign: element.verticalAlign,
      breakLine: false,
      fit: 'shrink'
    });
    return;
  }

  if (element.type === 'shape') {
    slide.addShape(mapShape(element), {
      x: element.x,
      y: element.y,
      w: element.w,
      h: element.h,
      rotate: element.rotation,
      fill: element.fill ? { color: normalizeColor(element.fill) } : undefined,
      line: {
        color: normalizeColor(element.stroke ?? '#000000'),
        transparency: element.stroke ? undefined : 100,
        width: element.strokeWidth ?? 0
      }
    });
    return;
  }

  if (element.type === 'image') {
    if (element.src.startsWith('data:')) {
      slide.addImage({
        data: element.src,
        x: element.x,
        y: element.y,
        w: element.w,
        h: element.h,
        transparency:
          element.opacity === undefined ? undefined : (1 - element.opacity) * 100
      });
      return;
    }

    slide.addText(element.alt ?? '图片占位', {
      x: element.x,
      y: element.y,
      w: element.w,
      h: element.h,
      color: '64748B',
      fontSize: 14,
      align: 'center',
      valign: 'middle'
    });
  }
}

function mapShape(element: ShapeElement) {
  if (element.shape === 'rect') {
    return 'rect';
  }
  if (element.shape === 'roundRect') {
    return 'roundRect';
  }
  if (element.shape === 'ellipse') {
    return 'ellipse';
  }
  return 'line';
}

function normalizeColor(color: string) {
  return color.replace('#', '').toUpperCase();
}
