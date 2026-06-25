import { AppFrame } from '@/components/app-frame';
import { ExportClient } from './ui';

export default function ExportPage({
  params,
  searchParams
}: {
  params: { id: string };
  searchParams: { deckId?: string };
}) {
  return (
    <AppFrame>
      <ExportClient projectId={params.id} deckId={searchParams.deckId} />
    </AppFrame>
  );
}
