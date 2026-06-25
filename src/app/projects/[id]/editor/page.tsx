import { AppFrame } from '@/components/app-frame';
import { EditorClient } from './ui';

export default function EditorPage({
  params,
  searchParams
}: {
  params: { id: string };
  searchParams: { deckId?: string };
}) {
  return (
    <AppFrame>
      <EditorClient projectId={params.id} deckId={searchParams.deckId} />
    </AppFrame>
  );
}
