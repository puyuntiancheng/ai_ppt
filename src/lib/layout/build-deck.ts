import {
  SLIDE_HEIGHT_IN,
  SLIDE_WIDTH_IN,
  deckSchema,
  type Deck,
  type DeckElement,
  type Slide,
  type SlideLayout
} from "@/lib/deck/schema";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createId, reindexSlides } from "@/lib/deck/utils";
import type { SlideContent } from "@/lib/ai/schemas";
import type { DeckTemplate, LayoutSlot } from "@/lib/templates";
import { fitText } from "./text-fit";

export type BuildDeckInput = {
  projectId: string;
  title: string;
  template: DeckTemplate;
  slides: SlideContent[];
};

export type LayoutWarning = {
  slideIndex: number;
  code: "TEXT_OVERFLOW" | "IMAGE_MISSING" | "CHART_PLACEHOLDER_CREATED";
  message: string;
};

export type BuildDeckResult = {
  deck: Deck;
  warnings: LayoutWarning[];
};

export type BuildSlideInput = {
  projectId: string;
  template: DeckTemplate;
  pageSpec: SlideContent;
};

export type BuildSlideResult = {
  slide: Slide;
  warnings: LayoutWarning[];
};

const artworkDataUriCache = new Map<string, string>();

export function buildDeck(input: BuildDeckInput): BuildDeckResult {
  const now = new Date().toISOString();
  const warnings: LayoutWarning[] = [];

  const slides = input.slides.map((content, slideIndex) => {
    const layout = selectLayout(content.layoutHint);
    const layoutDefinition =
      input.template.layouts[layout] ?? input.template.layouts["title-body"];

    if (!layoutDefinition) {
      throw new Error(`Template ${input.template.id} is missing layout ${layout}`);
    }
    const slots = layoutDefinition.slots;
    const elements: DeckElement[] = [];

    // Render decoration slots first (zIndex: 0, behind all content)
    const decoSlots = slots.filter((slot) => slot.role === "decoration");
    decoSlots.forEach((slot) => {
      elements.push(renderDecoration(slot, input.template.theme.primaryColor));
    });

    let zIndex = 1;

    const titleSlot = findSlot(slots, "title");
    if (titleSlot) {
      elements.push(
        makeTextElement({
          slot: titleSlot,
          text: content.title,
          color: titleSlot.color ?? input.template.theme.titleColor,
          fontFamily: input.template.theme.fontFamily,
          role: "title",
          zIndex: zIndex++,
          bold: titleSlot.bold ?? true,
          maxChars: 40,
          minFontSize: 22
        })
      );
    }

    // Render subtitle slot
    if (content.subtitle) {
      const subtitleSlot = findSlot(slots, "subtitle");
      if (subtitleSlot) {
        elements.push(
          makeTextElement({
            slot: subtitleSlot,
            text: content.subtitle,
            color: subtitleSlot.color ?? input.template.theme.bodyColor,
            fontFamily: input.template.theme.fontFamily,
            role: "subtitle",
            zIndex: zIndex++,
            maxChars: 100,
            minFontSize: 14
          })
        );
      }
    }

    const bodySlots = slots.filter((slot) => slot.role === "body");
    const bodyText = content.bodyPoints.slice(0, 5).join("\n");
    const bodyChunks = splitBodyPoints(content.bodyPoints, bodySlots.length);

    bodySlots.forEach((slot, slotIndex) => {
      const text = bodyChunks[slotIndex]?.join("\n") ?? bodyText;
      const element = makeTextElement({
        slot,
        text,
        color: slot.color ?? input.template.theme.bodyColor,
        fontFamily: input.template.theme.fontFamily,
        role: "body",
        zIndex: zIndex++,
        maxChars: 180,
        minFontSize: 14,
        bullet: layout !== "quote"
      });

      if (element.text.endsWith("...")) {
        warnings.push({
          slideIndex,
          code: "TEXT_OVERFLOW",
          message: `Slide ${slideIndex + 1} body text was truncated`
        });
      }

      elements.push(element);
    });

    if (content.visualSuggestion?.type === "chart") {
      const chartSlot = findSlot(slots, "chart") ?? findSlot(slots, "image");

      if (chartSlot) {
        elements.push({
          id: createId("el"),
          type: "shape",
          shape: "roundRect",
          x: chartSlot.x,
          y: chartSlot.y,
          w: chartSlot.w,
          h: chartSlot.h,
          fill: "#e0f2fe",
          stroke: input.template.theme.primaryColor,
          strokeWidth: 1,
          radius: 0.12,
          zIndex: zIndex++
        });
        elements.push(
          makeTextElement({
            slot: chartSlot,
            text: `图表占位\n${content.visualSuggestion.keywords?.join(" / ") ?? ""}`,
            color: input.template.theme.primaryColor,
            fontFamily: input.template.theme.fontFamily,
            role: "caption",
            zIndex: zIndex++,
            maxChars: 80,
            minFontSize: 14
          })
        );
        warnings.push({
          slideIndex,
          code: "CHART_PLACEHOLDER_CREATED",
          message: `Slide ${slideIndex + 1} created a chart placeholder`
        });
      }
    }

    const imageSlot = findSlot(slots, "image");
    const shouldRenderImage =
      Boolean(imageSlot?.useArtwork && input.template.artwork) ||
      content.visualSuggestion?.type === "image";

    if (shouldRenderImage) {

      if (!imageSlot) {
        warnings.push({
          slideIndex,
          code: "IMAGE_MISSING",
          message: `Slide ${slideIndex + 1} requested an image but no image slot exists`
        });
      } else {
        const artworkSrc = input.template.artwork
          ? loadArtworkDataUri(input.template.artwork.path)
          : undefined;
        elements.push({
          id: createId("el"),
          type: "image",
          assetId: artworkSrc ? `template-artwork:${input.template.id}` : "placeholder-image",
          src: artworkSrc ?? "placeholder:image",
          alt:
            content.visualSuggestion?.keywords?.join(" / ") ||
            input.template.artwork?.alt ||
            "图片占位",
          fit: "cover",
          x: imageSlot.x,
          y: imageSlot.y,
          w: imageSlot.w,
          h: imageSlot.h,
          zIndex: zIndex++
        });
      }
    }

    return {
      id: createId("slide"),
      index: slideIndex,
      title: content.title,
      layout,
      background:
        layoutDefinition.background ??
        ({
          type: "solid",
          color: input.template.theme.backgroundColor
        } as const),
      elements,
      notes: content.speakerNotes
    };
  });

  const deck = deckSchema.parse({
    id: createId("deck"),
    projectId: input.projectId,
    title: input.title,
    revision: 1,
    schemaVersion: 1,
    size: {
      width: SLIDE_WIDTH_IN,
      height: SLIDE_HEIGHT_IN
    },
    theme: input.template.theme,
    slides: reindexSlides(slides),
    createdAt: now,
    updatedAt: now
  });

  return { deck, warnings };
}

export function buildSlide(input: BuildSlideInput): BuildSlideResult {
  const result = buildDeck({
    projectId: input.projectId,
    title: input.pageSpec.title,
    template: input.template,
    slides: [input.pageSpec]
  });

  return {
    slide: result.deck.slides[0],
    warnings: result.warnings
  };
}

function loadArtworkDataUri(publicPath: string) {
  const cached = artworkDataUriCache.get(publicPath);
  if (cached) {
    return cached;
  }

  const relativePath = publicPath.replace(/^\/+/, "");
  const publicDir = path.resolve(process.cwd(), "public");
  const artworkPath = path.resolve(publicDir, relativePath);

  if (!artworkPath.startsWith(`${publicDir}${path.sep}`)) {
    throw new Error(`Template artwork path escapes public directory: ${publicPath}`);
  }

  const dataUri = `data:image/png;base64,${readFileSync(artworkPath).toString("base64")}`;
  artworkDataUriCache.set(publicPath, dataUri);
  return dataUri;
}

function selectLayout(layout: SlideLayout) {
  return layout === "blank" ? "title-body" : layout;
}

function findSlot(slots: LayoutSlot[], role: LayoutSlot["role"]) {
  return slots.find((slot) => slot.role === role);
}

function splitBodyPoints(points: string[], columns: number) {
  if (columns <= 1) {
    return [points.slice(0, 5)];
  }

  const midpoint = Math.ceil(points.length / columns);
  return Array.from({ length: columns }, (_, index) =>
    points.slice(index * midpoint, (index + 1) * midpoint)
  );
}

function renderDecoration(slot: LayoutSlot, primaryColor: string): DeckElement {
  if (!slot.decoration) {
    return {
      id: createId("el"),
      type: "shape",
      shape: "rect",
      x: slot.x,
      y: slot.y,
      w: slot.w,
      h: slot.h,
      fill: primaryColor,
      zIndex: 0
    };
  }

  const deco = slot.decoration!;
  return {
    id: createId("el"),
    type: "shape",
    shape: deco.shape as 'rect' | 'roundRect' | 'ellipse' | 'line',
    x: slot.x,
    y: slot.y,
    w: slot.w,
    h: slot.h,
    fill: deco.fill ?? primaryColor,
    stroke: deco.stroke,
    strokeWidth: deco.strokeWidth,
    radius: deco.radius,
    opacity: deco.opacity,
    zIndex: 0
  };
}

function makeTextElement(input: {
  slot: LayoutSlot;
  text: string;
  color: string;
  fontFamily: string;
  role: "title" | "subtitle" | "body" | "caption" | "footer";
  zIndex: number;
  maxChars: number;
  minFontSize: number;
  bold?: boolean;
  bullet?: boolean;
}) {
  const fitted = fitText({
    text: input.text,
    fontSize: input.slot.fontSize ?? 18,
    minFontSize: input.minFontSize,
    maxChars: input.maxChars
  });

  return {
    id: createId("el"),
    type: "text" as const,
    role: input.role,
    text: fitted.text,
    x: input.slot.x,
    y: input.slot.y,
    w: input.slot.w,
    h: input.slot.h,
    fontSize: fitted.fontSize,
    fontFamily: input.fontFamily,
    color: input.color,
    bold: input.bold,
    align: input.slot.align ?? "left",
    verticalAlign: "top" as const,
    lineHeight: fitted.lineHeight,
    bullet: input.bullet,
    zIndex: input.zIndex
  };
}
