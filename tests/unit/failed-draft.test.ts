import { describe, expect, it, vi } from 'vitest';
import {
  clearFailedDraft,
  failedDraftKey,
  persistFailedDraft
} from '@/lib/editor/failed-draft';
import type { Deck } from '@/lib/deck/schema';

describe('failed draft cache helpers', () => {
  it('uses a key scoped by user and deck', () => {
    expect(failedDraftKey('user_1', 'deck_1')).toBe('ai-ppt:draft:user_1:deck_1');
  });

  it('persists the failed deck, error message, and timestamp', () => {
    const storage = {
      setItem: vi.fn(),
      removeItem: vi.fn()
    };
    const deck = createDeck();

    persistFailedDraft(storage, 'user_1', deck, 'Network down', new Date('2026-06-24T10:00:00.000Z'));

    expect(storage.setItem).toHaveBeenCalledWith(
      'ai-ppt:draft:user_1:deck_1',
      JSON.stringify({
        deck,
        errorMessage: 'Network down',
        savedAt: '2026-06-24T10:00:00.000Z'
      })
    );
  });

  it('clears the user and deck scoped cache entry', () => {
    const storage = {
      setItem: vi.fn(),
      removeItem: vi.fn()
    };

    clearFailedDraft(storage, 'user_1', 'deck_1');

    expect(storage.removeItem).toHaveBeenCalledWith('ai-ppt:draft:user_1:deck_1');
  });
});

function createDeck(): Deck {
  return {
    schemaVersion: 1,
    id: 'deck_1',
    projectId: 'project_1',
    title: '保存失败样本',
    size: { width: 13.333, height: 7.5 },
    revision: 1,
    slides: [
      {
        id: 'slide_1',
        index: 0,
        title: '标题',
        layout: 'title-body',
        background: { type: 'solid', color: '#ffffff' },
        elements: []
      }
    ],
    theme: {
      id: 'business-report',
      name: '商务汇报',
      fontFamily: 'Microsoft YaHei',
      fallbackFonts: ['Arial', 'sans-serif'],
      titleColor: '#111827',
      bodyColor: '#334155',
      primaryColor: '#2563eb',
      backgroundColor: '#ffffff'
    },
    createdAt: '2026-06-24T10:00:00.000Z',
    updatedAt: '2026-06-24T10:00:00.000Z'
  };
}
