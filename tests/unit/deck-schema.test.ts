import { describe, expect, it } from 'vitest';
import { deckSchema, SLIDE_HEIGHT_IN, SLIDE_WIDTH_IN } from '@/lib/deck/schema';
import { migrateDeck } from '@/lib/deck/migrations';
import { inchToPx, pxToInch, sortElementsByZIndex } from '@/lib/deck/utils';

describe('deck schema and utilities', () => {
  it('validates a minimal deck', () => {
    const deck = deckSchema.parse(createMinimalDeck());

    expect(deck.slides).toHaveLength(1);
  });

  it('migrates current v1 decks and rejects unsupported versions', () => {
    const deck = createMinimalDeck();

    expect(migrateDeck(deck).schemaVersion).toBe(1);
    expect(() => migrateDeck({ ...deck, schemaVersion: 0 })).toThrow(
      'Unsupported Deck schemaVersion'
    );
  });

  it('rejects invalid colors', () => {
    const result = deckSchema.safeParse({
      id: 'deck_1',
      projectId: 'project_1',
      title: 'Bad Deck',
      revision: 1,
      schemaVersion: 1,
      size: { width: SLIDE_WIDTH_IN, height: SLIDE_HEIGHT_IN },
      theme: {
        id: 'theme_1',
        name: 'Theme',
        fontFamily: 'Microsoft YaHei',
        fallbackFonts: [],
        titleColor: 'blue',
        bodyColor: '#374151',
        primaryColor: '#2563eb',
        backgroundColor: '#ffffff'
      },
      slides: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString()
    });

    expect(result.success).toBe(false);
  });

  it('converts inches and pixels using 96px per inch', () => {
    expect(inchToPx(2, 1)).toBe(192);
    expect(pxToInch(192, 1)).toBe(2);
  });

  it('sorts elements by zIndex without mutating input', () => {
    const elements = [
      { id: 'b', type: 'shape' as const, shape: 'rect' as const, x: 0, y: 0, w: 1, h: 1, zIndex: 2 },
      { id: 'a', type: 'shape' as const, shape: 'rect' as const, x: 0, y: 0, w: 1, h: 1, zIndex: 1 }
    ];

    expect(sortElementsByZIndex(elements).map((element) => element.id)).toEqual([
      'a',
      'b'
    ]);
    expect(elements[0].id).toBe('b');
  });
});

function createMinimalDeck() {
  const now = new Date().toISOString();

  return {
    id: 'deck_1',
    projectId: 'project_1',
    title: '测试 Deck',
    revision: 1,
    schemaVersion: 1,
    size: {
      width: SLIDE_WIDTH_IN,
      height: SLIDE_HEIGHT_IN
    },
    theme: {
      id: 'theme_1',
      name: 'Theme',
      fontFamily: 'Microsoft YaHei',
      fallbackFonts: ['Arial'],
      titleColor: '#111827',
      bodyColor: '#374151',
      primaryColor: '#2563eb',
      backgroundColor: '#ffffff'
    },
    slides: [
      {
        id: 'slide_1',
        index: 0,
        layout: 'title-body',
        background: { type: 'solid', color: '#ffffff' },
        elements: [
          {
            id: 'element_1',
            type: 'text',
            text: '标题',
            x: 0.7,
            y: 0.45,
            w: 11.8,
            h: 0.7,
            fontSize: 28,
            color: '#111827',
            zIndex: 1
          }
        ]
      }
    ],
    createdAt: now,
    updatedAt: now
  };
}
