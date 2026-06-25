import { describe, expect, it, vi } from 'vitest';
import { pollExportJob } from '@/lib/export/client-export';

describe('client export polling', () => {
  it('returns the output when the export job succeeds', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        job: {
          status: 'SUCCEEDED',
          output: {
            url: '/api/assets/asset_1/content',
            fileName: 'report.pptx',
            size: 1024,
            mimeType: 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
          }
        }
      })
    );

    await expect(
      pollExportJob('job_1', { fetcher, sleep: noSleep })
    ).resolves.toMatchObject({
      url: '/api/assets/asset_1/content',
      fileName: 'report.pptx'
    });
  });

  it('throws the server error message when job lookup fails', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      jsonResponse(404, {
        error: {
          message: '任务不存在'
        }
      })
    );

    await expect(
      pollExportJob('missing_job', { fetcher, sleep: noSleep })
    ).rejects.toThrow('任务不存在');
  });

  it('throws the job failure message when the export job fails', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        job: {
          status: 'FAILED',
          error: {
            code: 'EXPORT_FAILED',
            message: '浏览器导出失败'
          }
        }
      })
    );

    await expect(
      pollExportJob('job_1', { fetcher, sleep: noSleep })
    ).rejects.toThrow('浏览器导出失败');
  });

  it('throws a timeout error after the configured attempts', async () => {
    const fetcher = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        job: {
          status: 'RUNNING'
        }
      })
    );

    await expect(
      pollExportJob('job_1', { fetcher, maxAttempts: 2, sleep: noSleep })
    ).rejects.toThrow('导出任务超时，请稍后重试');
    expect(fetcher).toHaveBeenCalledTimes(2);
  });
});

function jsonResponse(status: number, payload: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => payload
  } as Response;
}

async function noSleep() {
  return undefined;
}
