export function createPptxImportIdempotencyKey(input: {
  name: string;
  size: number;
  lastModified?: number;
}, nonce = Date.now()) {
  return [
    'import',
    'pptx',
    hashString(input.name),
    String(input.size),
    String(input.lastModified ?? 0),
    String(nonce)
  ].join(':');
}

function hashString(value: string) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return (hash >>> 0).toString(36);
}
