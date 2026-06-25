export type FitTextInput = {
  text: string;
  fontSize: number;
  minFontSize: number;
  maxChars: number;
  lineHeight?: number;
};

export type FitTextResult = {
  text: string;
  fontSize: number;
  lineHeight: number;
  truncated: boolean;
};

export function fitText(input: FitTextInput): FitTextResult {
  const lineHeight = Math.max(input.lineHeight ?? 1.25, 1.1);
  const compactText = input.text.trim();
  const isOverflowing = compactText.length > input.maxChars;
  const fontSize = isOverflowing
    ? Math.max(input.minFontSize, input.fontSize - 2)
    : input.fontSize;

  if (!isOverflowing) {
    return {
      text: compactText,
      fontSize,
      lineHeight,
      truncated: false
    };
  }

  const ellipsis = '...';
  const sliceLength = Math.max(0, input.maxChars - ellipsis.length);

  return {
    text: `${compactText.slice(0, sliceLength)}${ellipsis}`,
    fontSize,
    lineHeight: 1.1,
    truncated: true
  };
}
