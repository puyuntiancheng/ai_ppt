import { posix as path } from 'node:path';
import { XMLParser } from 'fast-xml-parser';
import JSZip from 'jszip';
import {
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  deckSchema,
  type Background,
  type Deck,
  type DeckElement,
  type Slide,
  type SlideComment,
  type SlideLayout
} from '@/lib/deck/schema';
import { createId, reindexSlides, roundInch } from '@/lib/deck/utils';
import { getTemplateById } from '@/lib/templates';

const EMU_PER_INCH = 914400;
const MAX_IMPORTED_SLIDES = 80;

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  parseAttributeValue: false,
  parseTagValue: false,
  trimValues: false
});

type XmlNode = Record<string, unknown>;

export type ImportPptxWarning = {
  slideIndex?: number;
  code: 'UNSUPPORTED_ELEMENT' | 'MISSING_MEDIA' | 'SLIDE_LIMIT';
  message: string;
};

export type ImportPptxInput = {
  projectId: string;
  title: string;
  templateId: string;
  fileName: string;
  buffer: Buffer;
};

export type ImportPptxResult = {
  deck: Deck;
  warnings: ImportPptxWarning[];
};

export async function importPptx(input: ImportPptxInput): Promise<ImportPptxResult> {
  const zip = await JSZip.loadAsync(input.buffer);
  const presentationXml = await readZipText(zip, 'ppt/presentation.xml');
  const presentation = parseXml(presentationXml)['p:presentation'] as XmlNode | undefined;

  if (!presentation) {
    throw new Error('Invalid PPTX: missing presentation.xml');
  }

  const template = getTemplateById(input.templateId);
  const sourceSize = readSourceSize(presentation);
  const slidePaths = await getSlidePaths(zip, presentation);
  const selectedSlidePaths = slidePaths.slice(0, MAX_IMPORTED_SLIDES);
  const warnings: ImportPptxWarning[] = [];
  const commentAuthors = await readCommentAuthors(zip);

  if (slidePaths.length > selectedSlidePaths.length) {
    warnings.push({
      code: 'SLIDE_LIMIT',
      message: `Imported first ${MAX_IMPORTED_SLIDES} slides from ${slidePaths.length}`
    });
  }

  const slides: Slide[] = [];

  for (const slidePath of selectedSlidePaths) {
    const slideIndex = slides.length;
    const slideXml = await readZipText(zip, slidePath);
    const slideRoot = parseXml(slideXml)['p:sld'] as XmlNode | undefined;

    if (!slideRoot) {
      warnings.push({
        slideIndex,
        code: 'UNSUPPORTED_ELEMENT',
        message: `Slide ${slideIndex + 1} could not be parsed`
      });
      continue;
    }

    const relationships = await readRelationships(zip, slidePath);
    const slide = await importSlide({
      zip,
      slideRoot,
      relationships,
      sourceSize,
      slideIndex,
      defaultBackground: template.theme.backgroundColor,
      commentAuthors,
      warnings
    });
    slides.push(slide);
  }

  if (slides.length === 0) {
    throw new Error('PPTX does not contain readable slides');
  }

  const now = new Date().toISOString();
  const deck = deckSchema.parse({
    id: createId('deck'),
    projectId: input.projectId,
    title: input.title || stripPptxExtension(input.fileName),
    revision: 1,
    schemaVersion: 1,
    size: {
      width: SLIDE_WIDTH_IN,
      height: SLIDE_HEIGHT_IN
    },
    theme: template.theme,
    slides: reindexSlides(slides),
    createdAt: now,
    updatedAt: now
  });

  return { deck, warnings };
}

async function importSlide(input: {
  zip: JSZip;
  slideRoot: XmlNode;
  relationships: Map<string, string>;
  sourceSize: { widthEmu: number; heightEmu: number };
  slideIndex: number;
  defaultBackground: string;
  commentAuthors: Map<string, string>;
  warnings: ImportPptxWarning[];
}): Promise<Slide> {
  const cSld = asNode(input.slideRoot['p:cSld']);
  const spTree = asNode(cSld?.['p:spTree']);
  const elements: DeckElement[] = [];
  let zIndex = 1;

  for (const shape of collectNodes(spTree?.['p:sp'])) {
    const imported = importShape(shape, input.sourceSize, zIndex);
    if (imported) {
      elements.push(imported);
      zIndex += 1;
    }
  }

  for (const picture of collectNodes(spTree?.['p:pic'])) {
    const imported = await importPicture({
      zip: input.zip,
      picture,
      relationships: input.relationships,
      sourceSize: input.sourceSize,
      zIndex,
      slideIndex: input.slideIndex,
      warnings: input.warnings
    });
    if (imported) {
      elements.push(imported);
      zIndex += 1;
    }
  }

  const titleElement = elements.find(
    (element): element is Extract<DeckElement, { type: 'text' }> =>
      element.type === 'text' && element.role === 'title'
  );
  const firstTextElement = elements.find(
    (element): element is Extract<DeckElement, { type: 'text' }> => element.type === 'text'
  );
  const title = titleElement?.text ?? firstTextElement?.text;
  const [notes, comments] = await Promise.all([
    readSlideNotes(input.zip, input.relationships),
    readSlideComments(input.zip, input.relationships, input.commentAuthors)
  ]);

  return {
    id: createId('slide'),
    index: input.slideIndex,
    title: firstLine(title) || `Slide ${input.slideIndex + 1}`,
    layout: inferLayout(elements),
    background: readSlideBackground(input.slideRoot, input.defaultBackground),
    elements,
    notes: notes || undefined,
    comments: comments.length > 0 ? comments : undefined
  };
}

async function readSlideNotes(zip: JSZip, relationships: Map<string, string>) {
  const notesPath = findRelatedPath(relationships, 'ppt/notesSlides/notesSlide');
  if (!notesPath) {
    return '';
  }

  const notesXml = await readZipTextOptional(zip, notesPath);
  const notesRoot = notesXml ? (parseXml(notesXml)['p:notes'] as XmlNode | undefined) : undefined;
  const shapeTree = asNode(asNode(notesRoot?.['p:cSld'])?.['p:spTree']);

  return collectNodes(shapeTree?.['p:sp'])
    .filter((shape) => !isNotesMetadataShape(shape))
    .map((shape) => readText(shape['p:txBody']))
    .filter(Boolean)
    .join('\n')
    .trim();
}

function isNotesMetadataShape(shape: XmlNode) {
  const placeholder = asNode(asNode(shape['p:nvSpPr'])?.['p:nvPr'])?.['p:ph'];
  return ['dt', 'ftr', 'sldNum'].includes(readAttr(placeholder, 'type') ?? '');
}

async function readSlideComments(
  zip: JSZip,
  relationships: Map<string, string>,
  commentAuthors: Map<string, string>
): Promise<SlideComment[]> {
  const commentsPath = findRelatedPath(relationships, 'ppt/comments/comment');
  if (!commentsPath) {
    return [];
  }

  const commentsXml = await readZipTextOptional(zip, commentsPath);
  const commentList = commentsXml
    ? (parseXml(commentsXml)['p:cmLst'] as XmlNode | undefined)
    : undefined;

  return collectNodes(commentList?.['p:cm']).flatMap((comment) => {
    const text = textNodeValue(comment['p:text']).trim();
    if (!text) {
      return [];
    }

    const authorId = readAttr(comment, 'authorId');
    return [{
      id: createId('imported_comment'),
      authorName: (authorId ? commentAuthors.get(authorId) : undefined) ?? 'Imported author',
      text: text.slice(0, 2000),
      createdAt: normalizeCommentDate(readAttr(comment, 'dt'))
    }];
  });
}

async function readCommentAuthors(zip: JSZip) {
  const authorsXml = await readZipTextOptional(zip, 'ppt/commentAuthors.xml');
  const authorList = authorsXml
    ? (parseXml(authorsXml)['p:cmAuthorLst'] as XmlNode | undefined)
    : undefined;
  const authors = new Map<string, string>();

  for (const author of collectNodes(authorList?.['p:cmAuthor'])) {
    const id = readAttr(author, 'id');
    const name = readAttr(author, 'name');
    if (id && name) {
      authors.set(id, name);
    }
  }

  return authors;
}

function findRelatedPath(relationships: Map<string, string>, prefix: string) {
  return Array.from(relationships.values()).find((filePath) => filePath.startsWith(prefix));
}

function normalizeCommentDate(value?: string) {
  const date = value ? new Date(value) : null;
  return date && !Number.isNaN(date.getTime()) ? date.toISOString() : new Date().toISOString();
}

function importShape(
  shape: XmlNode,
  sourceSize: { widthEmu: number; heightEmu: number },
  zIndex: number
): DeckElement | null {
  const text = readText(shape['p:txBody']);
  const frame = readFrame(asNode(shape['p:spPr'])?.['a:xfrm'], sourceSize);
  const placeholderType = readAttr(
    asNode(asNode(shape['p:nvSpPr'])?.['p:nvPr'])?.['p:ph'],
    'type'
  );
  const textStyle = readTextStyle(shape['p:txBody']);

  if (text) {
    return {
      id: createId('text'),
      type: 'text',
      role: isTitlePlaceholder(placeholderType) ? 'title' : 'body',
      text,
      ...frame,
      fontSize: textStyle.fontSize,
      fontFamily: textStyle.fontFamily,
      color: textStyle.color,
      bold: textStyle.bold,
      italic: textStyle.italic,
      align: textStyle.align,
      lineHeight: 1.15,
      zIndex
    };
  }

  const spPr = asNode(shape['p:spPr']);
  const preset = readAttr(asNode(spPr?.['a:prstGeom']), 'prst');
  const shapeType = mapShapePreset(preset);

  if (!shapeType) {
    return null;
  }

  return {
    id: createId('shape'),
    type: 'shape',
    shape: shapeType,
    fill: readSolidColor(spPr?.['a:solidFill']),
    stroke: readSolidColor(asNode(spPr?.['a:ln'])?.['a:solidFill']),
    strokeWidth: 1,
    radius: shapeType === 'roundRect' ? 0.12 : undefined,
    ...frame,
    zIndex
  };
}

async function importPicture(input: {
  zip: JSZip;
  picture: XmlNode;
  relationships: Map<string, string>;
  sourceSize: { widthEmu: number; heightEmu: number };
  zIndex: number;
  slideIndex: number;
  warnings: ImportPptxWarning[];
}): Promise<DeckElement | null> {
  const blip = asNode(asNode(input.picture['p:blipFill'])?.['a:blip']);
  const relationshipId = readAttr(blip, 'r:embed') ?? readAttr(blip, 'embed');
  const target = relationshipId ? input.relationships.get(relationshipId) : undefined;

  if (!target) {
    input.warnings.push({
      slideIndex: input.slideIndex,
      code: 'MISSING_MEDIA',
      message: `Slide ${input.slideIndex + 1} image relationship is missing`
    });
    return null;
  }

  const file = input.zip.file(target);
  if (!file) {
    input.warnings.push({
      slideIndex: input.slideIndex,
      code: 'MISSING_MEDIA',
      message: `Slide ${input.slideIndex + 1} image media is missing`
    });
    return null;
  }

  const bytes = await file.async('base64');
  const alt = readAttr(
    asNode(asNode(input.picture['p:nvPicPr'])?.['p:cNvPr']),
    'descr'
  );

  return {
    id: createId('image'),
    type: 'image',
    assetId: createId('imported_asset'),
    src: `data:${mimeTypeForPath(target)};base64,${bytes}`,
    alt: alt ?? path.basename(target),
    fit: 'contain',
    ...readFrame(asNode(input.picture['p:spPr'])?.['a:xfrm'], input.sourceSize),
    zIndex: input.zIndex
  };
}

async function getSlidePaths(zip: JSZip, presentation: XmlNode) {
  const rels = await readRelationships(zip, 'ppt/presentation.xml');
  const slideIds = collectNodes(asNode(presentation['p:sldIdLst'])?.['p:sldId']);
  const ordered = slideIds
    .map((slideId) => readAttr(slideId, 'r:id'))
    .map((relationshipId) => (relationshipId ? rels.get(relationshipId) : undefined))
    .filter((slidePath): slidePath is string => Boolean(slidePath));

  if (ordered.length > 0) {
    return ordered;
  }

  return Object.keys(zip.files)
    .filter((fileName) => /^ppt\/slides\/slide\d+\.xml$/.test(fileName))
    .sort((a, b) => slideNumber(a) - slideNumber(b));
}

async function readRelationships(zip: JSZip, sourcePath: string) {
  const dir = path.dirname(sourcePath);
  const name = path.basename(sourcePath);
  const relsPath = path.join(dir, '_rels', `${name}.rels`);
  const relsFile = zip.file(relsPath);
  const relationships = new Map<string, string>();

  if (!relsFile) {
    return relationships;
  }

  const root = parseXml(await relsFile.async('text')).Relationships as XmlNode | undefined;
  for (const relationship of collectNodes(root?.Relationship)) {
    const id = readAttr(relationship, 'Id');
    const target = readAttr(relationship, 'Target');

    if (id && target) {
      relationships.set(id, normalizeTarget(dir, target));
    }
  }

  return relationships;
}

function readSourceSize(presentation: XmlNode) {
  const slideSize = asNode(presentation['p:sldSz']);
  const widthEmu = toNumber(readAttr(slideSize, 'cx'), SLIDE_WIDTH_IN * EMU_PER_INCH);
  const heightEmu = toNumber(readAttr(slideSize, 'cy'), SLIDE_HEIGHT_IN * EMU_PER_INCH);

  return { widthEmu, heightEmu };
}

function readFrame(value: unknown, sourceSize: { widthEmu: number; heightEmu: number }) {
  const xfrm = asNode(value);
  const off = asNode(xfrm?.['a:off']);
  const ext = asNode(xfrm?.['a:ext']);
  const x = scaleX(toNumber(readAttr(off, 'x'), 0), sourceSize);
  const y = scaleY(toNumber(readAttr(off, 'y'), 0), sourceSize);
  const w = Math.max(0.1, scaleX(toNumber(readAttr(ext, 'cx'), sourceSize.widthEmu * 0.4), sourceSize));
  const h = Math.max(0.1, scaleY(toNumber(readAttr(ext, 'cy'), sourceSize.heightEmu * 0.12), sourceSize));

  return { x, y, w, h };
}

function readText(value: unknown) {
  const txBody = asNode(value);
  const paragraphs = collectNodes(txBody?.['a:p'])
    .map((paragraph) => {
      const runs = [
        ...collectNodes(paragraph['a:r']).map((run) => textNodeValue(asNode(run)?.['a:t'])),
        ...collectNodes(paragraph['a:fld']).map((field) => textNodeValue(asNode(field)?.['a:t']))
      ];

      return runs.join('');
    })
    .map((line) => line.trimEnd())
    .filter(Boolean);

  return paragraphs.join('\n').trim();
}

function readTextStyle(value: unknown) {
  const txBody = asNode(value);
  const firstParagraph = collectNodes(txBody?.['a:p'])[0];
  const firstRun = collectNodes(firstParagraph?.['a:r'])[0];
  const runProperties = asNode(firstRun?.['a:rPr']);
  const paragraphProperties = asNode(firstParagraph?.['a:pPr']);
  const color =
    readSolidColor(runProperties?.['a:solidFill']) ??
    readSolidColor(asNode(firstParagraph?.['a:endParaRPr'])?.['a:solidFill']) ??
    '#1f2937';
  const size = toNumber(readAttr(runProperties, 'sz'), 1800) / 100;

  return {
    fontSize: Math.max(8, Math.min(72, size)),
    fontFamily: readAttr(asNode(runProperties?.['a:latin']), 'typeface') ?? undefined,
    color,
    bold: isTrue(readAttr(runProperties, 'b')) || undefined,
    italic: isTrue(readAttr(runProperties, 'i')) || undefined,
    align: mapAlign(readAttr(paragraphProperties, 'algn'))
  };
}

function readSlideBackground(slideRoot: XmlNode, fallbackColor: string): Background {
  const color = readSolidColor(
    asNode(asNode(asNode(slideRoot['p:cSld'])?.['p:bg'])?.['p:bgPr'])?.['a:solidFill']
  );

  return {
    type: 'solid',
    color: color ?? fallbackColor
  };
}

function readSolidColor(value: unknown) {
  const solidFill = asNode(value);
  const srgb = asNode(solidFill?.['a:srgbClr']);
  const valueAttr = readAttr(srgb, 'val');

  if (valueAttr && /^[0-9a-fA-F]{6}$/.test(valueAttr)) {
    return `#${valueAttr.toUpperCase()}`;
  }

  return undefined;
}

function inferLayout(elements: DeckElement[]): SlideLayout {
  if (elements.some((element) => element.type === 'image')) {
    return 'image-text';
  }

  return 'title-body';
}

function mapShapePreset(value?: string | null) {
  if (value === 'rect') {
    return 'rect';
  }
  if (value === 'roundRect') {
    return 'roundRect';
  }
  if (value === 'ellipse') {
    return 'ellipse';
  }
  if (value === 'line') {
    return 'line';
  }
  return null;
}

function mapAlign(value?: string | null) {
  if (value === 'ctr') {
    return 'center' as const;
  }
  if (value === 'r') {
    return 'right' as const;
  }
  return 'left' as const;
}

function isTitlePlaceholder(value?: string | null) {
  return value === 'title' || value === 'ctrTitle' || value === 'subTitle';
}

function scaleX(value: number, sourceSize: { widthEmu: number }) {
  return roundInch((value / sourceSize.widthEmu) * SLIDE_WIDTH_IN);
}

function scaleY(value: number, sourceSize: { heightEmu: number }) {
  return roundInch((value / sourceSize.heightEmu) * SLIDE_HEIGHT_IN);
}

function collectNodes(value: unknown): XmlNode[] {
  if (!value) {
    return [];
  }

  return (Array.isArray(value) ? value : [value]).filter(isNode);
}

function asNode(value: unknown): XmlNode | undefined {
  return isNode(value) ? value : undefined;
}

function isNode(value: unknown): value is XmlNode {
  return Boolean(value && typeof value === 'object' && !Array.isArray(value));
}

function readAttr(node: unknown, name: string) {
  return typeof asNode(node)?.[`@_${name}`] === 'string'
    ? (asNode(node)?.[`@_${name}`] as string)
    : undefined;
}

function textNodeValue(value: unknown) {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') {
    return String(value);
  }

  return '';
}

function toNumber(value: string | undefined, fallback: number) {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function isTrue(value?: string | null) {
  return value === '1' || value === 'true';
}

function normalizeTarget(baseDir: string, target: string) {
  if (target.startsWith('/')) {
    return target.slice(1);
  }

  return path.normalize(path.join(baseDir, target));
}

function mimeTypeForPath(filePath: string) {
  const extension = path.extname(filePath).toLowerCase();

  if (extension === '.jpg' || extension === '.jpeg') {
    return 'image/jpeg';
  }
  if (extension === '.webp') {
    return 'image/webp';
  }
  if (extension === '.gif') {
    return 'image/gif';
  }
  return 'image/png';
}

function slideNumber(fileName: string) {
  return Number(fileName.match(/slide(\d+)\.xml$/)?.[1] ?? 0);
}

function firstLine(value?: string) {
  return value?.split(/\r?\n/).find(Boolean)?.trim();
}

function stripPptxExtension(fileName: string) {
  return fileName.replace(/\.pptx$/i, '') || 'Imported PPTX';
}

function parseXml(xml: string) {
  return xmlParser.parse(xml) as Record<string, unknown>;
}

async function readZipText(zip: JSZip, filePath: string) {
  const file = zip.file(filePath);

  if (!file) {
    throw new Error(`Invalid PPTX: missing ${filePath}`);
  }

  return file.async('text');
}

async function readZipTextOptional(zip: JSZip, filePath: string) {
  const file = zip.file(filePath);
  return file ? file.async('text') : undefined;
}
