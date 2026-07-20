import type { Browser } from 'playwright';
import type { Deck, DeckElement, ShapeElement, TextElement } from '@/lib/deck/schema';
import { sortElementsByZIndex } from '@/lib/deck/utils';
import { formatTextElementContent } from '@/lib/deck/text';

export const PDF_MIME_TYPE = 'application/pdf';

export async function exportPdf(
  deck: Deck,
  options: { previewUrl?: string } = {}
): Promise<Buffer> {
  const { chromium } = await import('playwright');
  let browser: Browser | null = null;

  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({
      viewport: {
        width: Math.round(deck.size.width * 96),
        height: Math.round(deck.size.height * 96)
      },
      deviceScaleFactor: 1
    });

    if (options.previewUrl) {
      await page.goto(options.previewUrl, { waitUntil: 'load' });
    } else {
      await page.setContent(renderDeckPreviewHtml(deck), { waitUntil: 'load' });
    }

    const pdf = await page.pdf({
      width: `${deck.size.width}in`,
      height: `${deck.size.height}in`,
      printBackground: true,
      preferCSSPageSize: true,
      margin: {
        top: '0',
        right: '0',
        bottom: '0',
        left: '0'
      }
    });

    return Buffer.from(pdf);
  } finally {
    await browser?.close();
  }
}

export function renderDeckPreviewHtml(deck: Deck) {
  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(deck.title)}</title>
  <style>
    @page { size: ${deck.size.width}in ${deck.size.height}in; margin: 0; }
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; background: #ffffff; }
    body {
      color: ${deck.theme.bodyColor};
      font-family: ${fontStack(deck.theme.fontFamily, deck.theme.fallbackFonts)};
      print-color-adjust: exact;
      -webkit-print-color-adjust: exact;
    }
    .slide {
      position: relative;
      width: ${deck.size.width}in;
      height: ${deck.size.height}in;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }
    .slide:last-child { page-break-after: auto; break-after: auto; }
    .element { position: absolute; overflow: hidden; }
    .text { white-space: pre-wrap; }
    .image-placeholder {
      display: grid;
      place-items: center;
      border: 1px dashed #94a3b8;
      background: #e2e8f0;
      color: #475569;
      font-size: 14px;
      text-align: center;
      padding: 8px;
    }
    .image-element {
      display: block;
      width: 100%;
      height: 100%;
    }
  </style>
</head>
<body>
${deck.slides.map(renderSlide).join('\n')}
</body>
</html>`;
}

function renderSlide(slide: Deck['slides'][number]) {
  const background =
    slide.background.type === 'solid' ? slide.background.color : '#ffffff';

  return `<section class="slide" data-slide-id="${escapeAttribute(
    slide.id
  )}" style="background:${background};">
${sortElementsByZIndex(slide.elements).map(renderElement).join('\n')}
</section>`;
}

function renderElement(element: DeckElement) {
  if (element.type === 'text') {
    return renderTextElement(element);
  }

  if (element.type === 'shape') {
    return renderShapeElement(element);
  }

  if (element.src.startsWith('data:')) {
    return `<img class="element image-element" alt="${escapeAttribute(
      element.alt ?? 'Image'
    )}" src="${escapeAttribute(element.src)}" style="${positionStyle(
      element
    )}object-fit:${element.fit};" />`;
  }

  return `<div class="element image-placeholder" style="${positionStyle(
    element
  )}">${escapeHtml(element.alt ?? 'Image placeholder')}</div>`;
}

function renderTextElement(element: TextElement) {
  const lineHeight = element.lineHeight ?? 1.2;

  return `<div class="element text" style="${positionStyle(element)}
font-family:${fontStack(element.fontFamily)};
font-size:${element.fontSize}px;
line-height:${lineHeight};
color:${element.color};
font-weight:${element.bold ? 700 : 400};
font-style:${element.italic ? 'italic' : 'normal'};
text-align:${element.align ?? 'left'};
display:flex;
align-items:${mapVerticalAlign(element.verticalAlign)};
justify-content:${mapHorizontalAlign(element.align)};">${escapeHtml(formatTextElementContent(element))}</div>`;
}

function renderShapeElement(element: ShapeElement) {
  if (element.shape === 'line') {
    return `<div class="element" style="${positionStyle(element)}
height:0;
border-top:${element.strokeWidth ?? 1}px solid ${element.stroke ?? '#000000'};"></div>`;
  }

  return `<div class="element" style="${positionStyle(element)}
background:${element.fill ?? 'transparent'};
border:${element.strokeWidth ?? 0}px solid ${element.stroke ?? 'transparent'};
border-radius:${element.shape === 'ellipse' ? '50%' : `${element.radius ?? 0}px`};"></div>`;
}

function positionStyle(element: DeckElement) {
  const rotation = element.rotation ? `rotate(${element.rotation}deg)` : 'none';

  return `left:${element.x}in;
top:${element.y}in;
width:${element.w}in;
height:${element.h}in;
z-index:${element.zIndex};
opacity:${element.opacity ?? 1};
transform:${rotation};
transform-origin:center center;`;
}

function fontStack(fontFamily?: string, fallbackFonts: string[] = []) {
  const fonts = [fontFamily, ...fallbackFonts, 'Arial', 'sans-serif']
    .filter(Boolean)
    .map((font) => (font!.includes(' ') ? `'${font!.replace(/'/g, "\\'")}'` : font));

  return fonts.join(', ');
}

function mapVerticalAlign(align: TextElement['verticalAlign']) {
  if (align === 'bottom') {
    return 'flex-end';
  }
  if (align === 'middle') {
    return 'center';
  }
  return 'flex-start';
}

function mapHorizontalAlign(align: TextElement['align']) {
  if (align === 'center') {
    return 'center';
  }
  if (align === 'right') {
    return 'flex-end';
  }
  return 'flex-start';
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function escapeAttribute(value: string) {
  return escapeHtml(value).replace(/`/g, '&#96;');
}
