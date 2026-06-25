import { AppFrame } from '@/components/app-frame';
import { OutlineClient } from './ui';

export default function OutlinePage({
  params,
  searchParams
}: {
  params: { id: string };
  searchParams: { jobId?: string };
}) {
  return (
    <AppFrame>
      <OutlineClient projectId={params.id} jobId={searchParams.jobId} />
    </AppFrame>
  );
}
