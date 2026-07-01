import { describe, expect, it } from "vitest";
import { slideContentListSchema, type SlideContent } from "@/lib/ai/schemas";
import { MockAIProvider } from "@/lib/ai/mock-provider";
import { getTemplateById, builtinTemplates } from "@/lib/templates";
import { buildDeck } from "@/lib/layout/build-deck";
import { fitText } from "@/lib/layout/text-fit";
import { SLIDE_HEIGHT_IN, SLIDE_WIDTH_IN, type DeckElement, type TextElement } from "@/lib/deck/schema";

describe("layout engine", () => {
  it("builds a valid deck from mock slide content", async () => {
    const provider = new MockAIProvider();
    const slideContent = await provider.generateJson({
      systemPrompt: "",
      userPrompt: "",
      schemaName: "SlideContentList",
      schema: slideContentListSchema
    });

    const result = buildDeck({
      projectId: "project_1",
      title: "新能源汽车行业趋势分析",
      template: getTemplateById("business-report"),
      slides: slideContent
    });

    expect(result.deck.schemaVersion).toBe(1);
    expect(result.deck.slides).toHaveLength(10);
    expect(result.deck.slides[0].elements.length).toBeGreaterThan(0);
    expect(result.warnings.some((warning) => warning.code === "CHART_PLACEHOLDER_CREATED")).toBe(true);
  });

  it("fits long text by truncating and reducing line height", () => {
    const result = fitText({
      text: "这是一段非常长的中文文本".repeat(20),
      fontSize: 18,
      minFontSize: 14,
      maxChars: 30
    });

    expect(result.truncated).toBe(true);
    expect(result.text.endsWith("...")).toBe(true);
    expect(result.fontSize).toBe(16);
    expect(result.lineHeight).toBe(1.1);
  });

  it("builds bounded elements and warnings for long Chinese slide text", () => {
    const longContent: SlideContent[] = [
      {
        outlineSlideId: "outline_long_1",
        title: "这是一个用于验证中文长标题不会破坏版式边界的超长页面标题".repeat(3),
        bodyPoints: Array.from({ length: 8 }, (_, index) =>
          `第${index + 1}条关键要点包含非常长的中文描述，用来验证正文被截断、字号收敛，并且不会越过幻灯片画布边界。`.repeat(4)
        ),
        visualSuggestion: { type: "none" },
        speakerNotes: "长中文文本布局测试",
        layoutHint: "title-body"
      }
    ];

    const result = buildDeck({
      projectId: "project_long_text",
      title: "长中文文本布局测试",
      template: getTemplateById("business-report"),
      slides: longContent
    });
    const slide = result.deck.slides[0];
    const textElements = slide.elements.filter((el): el is TextElement => el.type === "text");

    expect(result.warnings.some((warning) => warning.code === "TEXT_OVERFLOW")).toBe(true);
    expect(textElements.some((el) => el.text.endsWith("..."))).toBe(true);

    for (const element of slide.elements) {
      expect(element.x).toBeGreaterThanOrEqual(0);
      expect(element.y).toBeGreaterThanOrEqual(0);
      expect(element.x + element.w).toBeLessThanOrEqual(SLIDE_WIDTH_IN);
      expect(element.y + element.h).toBeLessThanOrEqual(SLIDE_HEIGHT_IN);
    }

    for (const element of textElements) {
      expect(element.fontSize).toBeGreaterThanOrEqual(14);
      expect(element.lineHeight).toBeGreaterThanOrEqual(1.1);
    }
  });

  it("renders decoration shapes on every non-blank layout", () => {
    const content: SlideContent[] = [
      { outlineSlideId: "s1", title: "封面", subtitle: "副标题", bodyPoints: ["点1"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "cover" as const },
      { outlineSlideId: "s2", title: "章节", bodyPoints: ["Q3 完成"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "section" as const },
      { outlineSlideId: "s3", title: "正文", subtitle: "副标题", bodyPoints: ["点1"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "title-body" as const },
      { outlineSlideId: "s4", title: "引用", bodyPoints: ["真正重要的是..."], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "quote" as const },
      { outlineSlideId: "s5", title: "总结", bodyPoints: ["总结内容"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "summary" as const },
    ];

    for (const template of builtinTemplates) {
      const result = buildDeck({ projectId: "test", title: template.name, template, slides: content });
      for (const slide of result.deck.slides) {
        if (slide.layout === "blank") continue;
        const decos = slide.elements.filter((el) => el.type === "shape" && el.zIndex === 0);
        expect(decos.length, `${template.id} ${slide.layout}: should have decorations`).toBeGreaterThanOrEqual(1);
      }
    }
  });

  it("renders subtitle when SlideContent.subtitle is provided and slot exists", () => {
    const template = getTemplateById("business-report");
    const content: SlideContent[] = [
      { outlineSlideId: "s1", title: "标题", subtitle: "这是一个副标题", bodyPoints: ["点1"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "cover" as const },
    ];

    const result = buildDeck({ projectId: "test", title: "Subtitle Test", template, slides: content });
    const coverSlide = result.deck.slides[0];
    const subtitles = coverSlide.elements.filter((el): el is TextElement => el.type === "text" && el.role === "subtitle");
    expect(subtitles).toHaveLength(1);
    expect(subtitles[0].text).toContain("副标题");
  });

  it("skips subtitle when SlideContent does not provide one", () => {
    const template = getTemplateById("business-report");
    const content: SlideContent[] = [
      { outlineSlideId: "s1", title: "标题", bodyPoints: ["点1", "点2"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "title-body" as const },
    ];

    const result = buildDeck({ projectId: "test", title: "No Subtitle Test", template, slides: content });
    const slide = result.deck.slides[0];
    const subtitles = slide.elements.filter((el): el is TextElement => el.type === "text" && el.role === "subtitle");
    expect(subtitles).toHaveLength(0);
  });

  it("section layout has distinct background color different from default", () => {
    const content: SlideContent[] = [
      { outlineSlideId: "s1", title: "章节", bodyPoints: ["里程碑"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "section" as const },
    ];

    for (const template of builtinTemplates) {
      const result = buildDeck({ projectId: "test", title: template.name, template, slides: content });
      const slide = result.deck.slides[0];
      expect(slide.background.type).toBe("solid");
      // section should have a non-white, distinct background
      if (slide.background.type === "solid") {
        expect(slide.background.color).not.toBe(template.theme.backgroundColor);
      }
    }
  });

  it("all three templates produce valid decks with decorating elements", () => {
    const content: SlideContent[] = [
      { outlineSlideId: "s1", title: "项目概览", subtitle: "Q2业务进展", bodyPoints: ["要点A", "要点B"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "cover" as const },
      { outlineSlideId: "s2", title: "分析", subtitle: "市场分析", bodyPoints: ["1", "2"], visualSuggestion: { type: "image" as const, keywords: ["team"] }, speakerNotes: "", layoutHint: "image-text" as const },
      { outlineSlideId: "s3", title: "双栏", subtitle: "对比", bodyPoints: ["左1", "左2", "右1", "右2"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "two-column" as const },
      { outlineSlideId: "s4", title: "", bodyPoints: ["名言警句内容"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "quote" as const },
      { outlineSlideId: "s5", title: "总结", bodyPoints: ["总结点1", "总结点2"], visualSuggestion: { type: "none" as const }, speakerNotes: "", layoutHint: "summary" as const },
    ];

    for (const template of builtinTemplates) {
      const result = buildDeck({ projectId: "test", title: template.name, template, slides: content });
      expect(result.deck.slides).toHaveLength(5);

      const decoCount = result.deck.slides.reduce((sum, s) =>
        sum + s.elements.filter((el) => el.type === "shape" && el.zIndex === 0).length, 0
      );
      expect(decoCount, `${template.id}: should have decorations`).toBeGreaterThanOrEqual(5);

      const cover = result.deck.slides[0];
      expect(cover.elements.some((el) => el.type === "text" && el.role === "subtitle")).toBe(true);
    }
  });
});
