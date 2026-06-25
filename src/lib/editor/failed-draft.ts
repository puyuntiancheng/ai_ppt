import type { Deck } from '@/lib/deck/schema';

export type FailedDraftStorage = Pick<Storage, 'setItem' | 'removeItem'>;

export function failedDraftKey(userId: string, deckId: string) {
  return `ai-ppt:draft:${userId}:${deckId}`;
}

export function persistFailedDraft(
  storage: FailedDraftStorage,
  userId: string,
  deck: Deck,
  errorMessage: string,
  savedAt = new Date()
) {
  storage.setItem(
    failedDraftKey(userId, deck.id),
    JSON.stringify({
      deck,
      errorMessage,
      savedAt: savedAt.toISOString()
    })
  );
}

export function clearFailedDraft(
  storage: FailedDraftStorage,
  userId: string,
  deckId: string
) {
  storage.removeItem(failedDraftKey(userId, deckId));
}
