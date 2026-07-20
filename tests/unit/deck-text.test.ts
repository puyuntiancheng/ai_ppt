import { describe, expect, it } from 'vitest';
import { formatTextElementContent } from '@/lib/deck/text';

describe('deck text formatting', () => {
  it('adds one visible bullet to each non-empty line', () => {
    expect(formatTextElementContent({ text: '第一项\n\n第二项', bullet: true })).toBe(
      '• 第一项\n\n• 第二项'
    );
  });

  it('preserves plain text when bullets are disabled', () => {
    expect(formatTextElementContent({ text: '引用内容', bullet: false })).toBe('引用内容');
  });
});
