import { deckSchema, type Deck } from './schema';

export function migrateDeck(input: unknown): Deck {
  const candidate = input as { schemaVersion?: unknown };

  if (candidate.schemaVersion === 1) {
    return deckSchema.parse(input);
  }

  throw new Error('Unsupported Deck schemaVersion');
}
