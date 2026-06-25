export type ExportOutput = {
  url?: string;
  fileName?: string;
  size?: number;
  mimeType?: string;
};
export type ReadyExportOutput = ExportOutput & { url: string };

export type PollExportJobOptions = {
  maxAttempts?: number;
  intervalMs?: number;
  fetcher?: typeof fetch;
  sleep?: (durationMs: number) => Promise<void>;
};

type JobStatusResponse = {
  job?: {
    status?: string;
    output?: ExportOutput | null;
    error?: {
      code?: string;
      message?: string;
    } | null;
  };
  error?: {
    message?: string;
  };
};

export async function pollExportJob(
  jobId: string,
  options: PollExportJobOptions = {}
): Promise<ReadyExportOutput> {
  const {
    maxAttempts = 60,
    intervalMs = 500,
    fetcher = fetch,
    sleep = defaultSleep
  } = options;

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const response = await fetcher(`/api/jobs/${jobId}`);
    const payload = (await response.json().catch(() => ({}))) as JobStatusResponse;

    if (!response.ok) {
      throw new Error(payload.error?.message ?? `导出任务查询失败：HTTP ${response.status}`);
    }

    if (!payload.job) {
      throw new Error('导出任务状态响应无效');
    }

    if (payload.job.status === 'SUCCEEDED') {
      const output = payload.job.output;

      if (!output?.url) {
        throw new Error('导出任务已完成但缺少下载地址');
      }

      return {
        ...output,
        url: output.url
      };
    }

    if (payload.job.status === 'FAILED') {
      throw new Error(payload.job.error?.message ?? payload.job.error?.code ?? '导出任务失败');
    }

    await sleep(intervalMs);
  }

  throw new Error('导出任务超时，请稍后重试');
}

export async function downloadExportFile(url: string, fileName: string) {
  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(`导出文件下载失败：HTTP ${response.status}`);
  }

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');

  link.href = objectUrl;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(objectUrl);
}

function defaultSleep(durationMs: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, durationMs));
}
