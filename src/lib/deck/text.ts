import type { TextElement } from '@/lib/deck/schema';

export function formatTextElementContent(
  element: Pick<TextElement, 'text' | 'bullet'>
) {
  if (!element.bullet) {
    return element.text;
  }

  return element.text
    .split('\n')
    .map((line) => (line.trim() ? `• ${line}` : line))
    .join('\n');
}
