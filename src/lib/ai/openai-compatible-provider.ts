import type { AIProvider, GenerateJsonInput } from './provider';

export class OpenAICompatibleProvider implements AIProvider {
  constructor(
    private readonly config: {
      baseUrl: string;
      apiKey: string;
      model: string;
    }
  ) {}

  async generateJson<T>(input: GenerateJsonInput<T>): Promise<T> {
    const maxAttempts = 3;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      const response = await fetch(`${this.config.baseUrl}/chat/completions`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: `Bearer ${this.config.apiKey}`
        },
        body: JSON.stringify({
          model: this.config.model,
          temperature: input.temperature ?? 0.2,
          response_format: { type: 'json_object' },
          messages: [
            { role: 'system', content: input.systemPrompt },
            { role: 'user', content: buildUserPrompt(input.userPrompt, attempt) }
          ]
        }),
        signal: AbortSignal.timeout(input.timeoutMs ?? 120000)
      });

      if (!response.ok) {
        throw new Error(`AI provider failed with HTTP ${response.status}`);
      }

      try {
        const payload = (await response.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const content = payload.choices?.[0]?.message?.content;

        if (!content) {
          throw new Error('AI provider returned an empty response');
        }

        return input.schema.parse(
          normalizeJsonForSchema(JSON.parse(content), input.schemaName)
        );
      } catch (error) {
        lastError = error;
      }
    }

    throw new Error(
      `AI provider returned invalid ${input.schemaName} JSON after ${maxAttempts} attempts: ${
        lastError instanceof Error ? lastError.message : String(lastError)
      }`
    );
  }
}

function buildUserPrompt(userPrompt: string, attempt: number) {
  if (attempt === 1) {
    return userPrompt;
  }

  return `${userPrompt}\n\nPrevious response did not match the required JSON schema. Return only valid JSON for the requested schema.`;
}

function normalizeJsonForSchema(value: unknown, schemaName?: string): unknown {
  if (schemaName === 'Outline') {
    return normalizeOutlineJson(value);
  }

  if (schemaName === 'SlideContentList') {
    return normalizeSlideContentListJson(value);
  }

  return normalizeGenericJson(value);
}

function normalizeGenericJson(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) => normalizeGenericJson(item));
  }

  if (!value || typeof value !== 'object') {
    return value;
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, nestedValue]) => [
      key,
      shouldStringifyIdentifier(key) && typeof nestedValue === 'number'
        ? String(nestedValue)
        : normalizeGenericJson(nestedValue)
    ])
  );
}

function normalizeOutlineJson(value: unknown): unknown {
  const unwrapped = unwrapCommonPayload(value);

  if (!unwrapped || typeof unwrapped !== 'object' || Array.isArray(unwrapped)) {
    return normalizeJsonForSchema(unwrapped);
  }

  const record = unwrapped as Record<string, unknown>;
  const rawSlides = Array.isArray(record.slides)
    ? record.slides
    : Array.isArray(record.outline)
      ? record.outline
      : Array.isArray(record.pages)
        ? record.pages
        : Array.isArray(record.sections)
          ? record.sections
          : undefined;

  const normalized = normalizeJsonForSchema(record) as Record<string, unknown>;

  if (rawSlides && !Array.isArray(record.slides)) {
    normalized.slides = rawSlides.map((slide, index) => normalizeOutlineSlide(slide, index));
  }

  return normalized;
}

function normalizeOutlineSlide(value: unknown, index: number) {
  const normalized = normalizeJsonForSchema(value) as Record<string, unknown>;
  const rawContent = normalized.content;
  const rawKeyPoints = normalized.keyPoints ?? normalized.key_points;
  const keyPoints = Array.isArray(rawKeyPoints)
    ? rawKeyPoints
    : Array.isArray(rawContent)
      ? rawContent
      : typeof rawContent === 'string'
        ? rawContent
            .split(/\r?\n/)
            .map((item) => item.replace(/^[-*\d.、\s]+/, '').trim())
            .filter(Boolean)
        : [];

  return {
    ...normalized,
    id: String(normalized.id ?? normalized.slide_number ?? normalized.index ?? `slide_${index + 1}`),
    title: String(normalized.title ?? `第 ${index + 1} 页`),
    purpose: String(normalized.purpose ?? normalized.title ?? `说明第 ${index + 1} 页内容`),
    keyPoints: keyPoints.map((item) => String(item)).filter(Boolean).slice(0, 5),
    layoutHint: normalizeLayoutHint(normalized.layoutHint ?? normalized.layout_hint)
  };
}

function normalizeSlideContentListJson(value: unknown): unknown {
  const unwrapped = unwrapCommonPayload(value);

  if (Array.isArray(unwrapped)) {
    return unwrapped.map((slide, index) => normalizeSlideContent(slide, index));
  }

  if (!unwrapped || typeof unwrapped !== 'object') {
    return normalizeGenericJson(unwrapped);
  }

  const record = unwrapped as Record<string, unknown>;
  const rawSlides = Array.isArray(record.slides)
    ? record.slides
    : Array.isArray(record.slideContent)
      ? record.slideContent
      : Array.isArray(record.slide_content)
        ? record.slide_content
        : Array.isArray(record.pages)
          ? record.pages
          : Array.isArray(record.items)
            ? record.items
            : Array.isArray(record.content)
              ? record.content
              : undefined;

  if (rawSlides) {
    return rawSlides.map((slide, index) => normalizeSlideContent(slide, index));
  }

  return [normalizeSlideContent(record, 0)];
}

function normalizeSlideContent(value: unknown, index: number) {
  const normalized = normalizeGenericJson(value) as Record<string, unknown>;
  const bodyPoints = normalizeStringList(
    normalized.bodyPoints ??
      normalized.body_points ??
      normalized.keyPoints ??
      normalized.key_points ??
      normalized.bulletPoints ??
      normalized.bullet_points ??
      normalized.points ??
      normalized.content ??
      normalized.summary
  ).slice(0, 8);

  return {
    ...normalized,
    outlineSlideId: String(
      normalized.outlineSlideId ??
        normalized.outline_slide_id ??
        normalized.slideId ??
        normalized.slide_id ??
        normalized.id ??
        `slide_${index + 1}`
    ),
    title: String(normalized.title ?? `Slide ${index + 1}`),
    subtitle:
      normalized.subtitle === undefined ? undefined : String(normalized.subtitle),
    bodyPoints,
    visualSuggestion: normalizeVisualSuggestion(
      normalized.visualSuggestion ??
        normalized.visual_suggestion ??
        normalized.visual ??
        normalized.image ??
        normalized.chart
    ),
    speakerNotes:
      normalized.speakerNotes === undefined && normalized.speaker_notes === undefined && normalized.notes === undefined
        ? undefined
        : String(normalized.speakerNotes ?? normalized.speaker_notes ?? normalized.notes),
    layoutHint: normalizeLayoutHint(
      normalized.layoutHint ?? normalized.layout_hint ?? normalized.layout
    )
  };
}

function normalizeVisualSuggestion(value: unknown) {
  if (!value || typeof value !== 'object') {
    return { type: 'none' as const };
  }

  const record = normalizeGenericJson(value) as Record<string, unknown>;
  const type = ['image', 'chart', 'none'].includes(String(record.type))
    ? (String(record.type) as 'image' | 'chart' | 'none')
    : record.chartData || record.chart_data
      ? 'chart'
      : record.src || record.url || record.keywords
        ? 'image'
        : 'none';

  return {
    type,
    keywords: normalizeStringList(record.keywords ?? record.keyword ?? record.alt),
    chartData: type === 'chart' ? normalizeChartData(record.chartData ?? record.chart_data) : undefined
  };
}

function normalizeChartData(value: unknown) {
  if (!value || typeof value !== 'object') {
    return undefined;
  }

  const record = normalizeGenericJson(value) as Record<string, unknown>;
  const chartType = ['bar', 'line', 'pie'].includes(String(record.chartType ?? record.chart_type))
    ? String(record.chartType ?? record.chart_type)
    : 'bar';
  const categories = normalizeStringList(record.categories);
  const rawSeries = Array.isArray(record.series) ? record.series : [];
  const series = rawSeries
    .map((item, index) => {
      if (!item || typeof item !== 'object') {
        return undefined;
      }

      const seriesRecord = normalizeGenericJson(item) as Record<string, unknown>;
      const values = Array.isArray(seriesRecord.values)
        ? seriesRecord.values.map(Number).filter((number) => Number.isFinite(number))
        : [];

      return {
        name: String(seriesRecord.name ?? `Series ${index + 1}`),
        values
      };
    })
    .filter((item): item is { name: string; values: number[] } => Boolean(item));

  if (!categories.length || !series.length) {
    return undefined;
  }

  return {
    chartType,
    categories,
    series
  };
}

function normalizeStringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => String(item).trim()).filter(Boolean);
  }

  if (typeof value === 'string') {
    return value
      .split(/\r?\n|[;；]/)
      .map((item) => item.replace(/^[-*\d.、\s]+/, '').trim())
      .filter(Boolean);
  }

  if (value && typeof value === 'object') {
    return Object.values(value).flatMap((item) => normalizeStringList(item));
  }

  return [];
}

function unwrapCommonPayload(value: unknown): unknown {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return value;
  }

  const record = value as Record<string, unknown>;

  for (const key of ['data', 'result', 'presentation']) {
    const nested = record[key];
    if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
      return nested;
    }
  }

  if (
    record.outline &&
    typeof record.outline === 'object' &&
    !Array.isArray(record.outline) &&
    !record.slides
  ) {
    return record.outline;
  }

  return value;
}

function normalizeLayoutHint(value: unknown) {
  return typeof value === 'string' &&
    ['cover', 'section', 'title-body', 'two-column', 'image-text', 'quote', 'summary', 'blank'].includes(value)
    ? value
    : 'title-body';
}

function shouldStringifyIdentifier(key: string) {
  return key === 'id' || key.endsWith('Id');
}
