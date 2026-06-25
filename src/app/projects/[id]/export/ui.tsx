'use client';

import { useCallback, useEffect, useState } from 'react';
import type { Deck } from '@/lib/deck/schema';
import {
  downloadExportFile,
  pollExportJob,
  type ExportOutput
} from '@/lib/export/client-export';

type ExportFormat = 'pptx' | 'pdf';

export function ExportClient({
  projectId,
  deckId
}: {
  projectId: string;
  deckId?: string;
}) {
  const [deck, setDeck] = useState<Deck | null>(null);
  const [status, setStatus] = useState('加载导出信息中');
  const [isExporting, setIsExporting] = useState<ExportFormat | null>(null);
  const [lastOutput, setLastOutput] = useState<ExportOutput | null>(null);

  const loadDeck = useCallback(async () => {
    setStatus('加载导出信息中');
    let targetDeckId = deckId;

    if (!targetDeckId) {
      const projectResponse = await fetch(`/api/projects/${projectId}`);
      const projectPayload = await projectResponse.json();

      if (!projectResponse.ok) {
        setStatus(projectPayload.error?.message ?? '项目加载失败');
        return;
      }

      targetDeckId = projectPayload.project?.currentDeckId;
    }

    if (!targetDeckId) {
      setStatus('项目还没有可导出的 Deck');
      return;
    }

    const deckResponse = await fetch(`/api/decks/${targetDeckId}`);
    const deckPayload = await deckResponse.json();

    if (!deckResponse.ok) {
      setStatus(deckPayload.error?.message ?? 'Deck 加载失败');
      return;
    }

    setDeck(deckPayload.deck);
    setStatus('可导出');
  }, [deckId, projectId]);

  useEffect(() => {
    void loadDeck();
  }, [loadDeck]);

  async function exportDeck(format: ExportFormat) {
    if (!deck || isExporting) {
      return;
    }

    const label = format.toUpperCase();
    setIsExporting(format);
    setLastOutput(null);
    setStatus(`正在创建 ${label} 导出任务`);

    try {
      const exportResponse = await fetch(`/api/export/${format}`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ deckId: deck.id })
      });
      const exportPayload = await exportResponse.json();

      if (!exportResponse.ok) {
        setStatus(exportPayload.error?.message ?? '导出任务创建失败');
        return;
      }

      setStatus(`${label} 导出中`);
      const output = await pollExportJob(exportPayload.jobId as string);

      await downloadExportFile(output.url, output.fileName ?? `${deck.title}.${format}`);
      setLastOutput(output);
      setStatus(`${label} 已导出`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '导出失败');
    } finally {
      setIsExporting(null);
    }
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <div>
          <h1 style={{ margin: 0 }}>导出</h1>
          <p className="status" data-testid="export-status">
            {status}
            {deck ? ` · ${deck.slides.length} 页 · revision ${deck.revision}` : ''}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <a
            className="button"
            data-testid="back-to-editor"
            href={`/projects/${projectId}/editor${deck ? `?deckId=${deck.id}` : ''}`}
          >
            返回编辑器
          </a>
          <button
            className="button primary"
            data-testid="export-page-pptx"
            disabled={!deck || Boolean(isExporting)}
            onClick={() => void exportDeck('pptx')}
            type="button"
          >
            {isExporting === 'pptx' ? '导出中' : '导出 PPTX'}
          </button>
          <button
            className="button"
            data-testid="export-page-pdf"
            disabled={!deck || Boolean(isExporting)}
            onClick={() => void exportDeck('pdf')}
            type="button"
          >
            {isExporting === 'pdf' ? '导出中' : '导出 PDF'}
          </button>
        </div>
      </div>

      <section className="panel stack">
        {deck ? (
          <>
            <div>
              <h2 style={{ margin: 0 }}>{deck.title}</h2>
            </div>
            <div
              style={{
                display: 'grid',
                gap: 8,
                gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))'
              }}
            >
              <Metric label="页面数" value={`${deck.slides.length}`} />
              <Metric label="尺寸" value={`${deck.size.width} x ${deck.size.height} in`} />
              <Metric label="模板" value={deck.theme.name} />
              <Metric label="版本" value={`revision ${deck.revision}`} />
            </div>
          </>
        ) : (
          <p className="status">生成 Deck 后即可导出。</p>
        )}

        {lastOutput ? (
          <div
            data-testid="export-output"
            style={{
              border: '1px solid #e2e8f0',
              borderRadius: 8,
              padding: 12
            }}
          >
            <strong>{lastOutput.fileName ?? '导出文件'}</strong>
            <p className="status" style={{ marginBottom: 0 }}>
              {lastOutput.mimeType ?? 'application/octet-stream'}
              {lastOutput.size ? ` · ${Math.round(lastOutput.size / 1024)} KB` : ''}
            </p>
          </div>
        ) : null}
      </section>
    </div>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <div
      style={{
        border: '1px solid #e2e8f0',
        borderRadius: 8,
        padding: 12
      }}
    >
      <p className="status" style={{ margin: 0 }}>
        {label}
      </p>
      <strong>{value}</strong>
    </div>
  );
}
