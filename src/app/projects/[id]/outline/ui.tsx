'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import type { Outline } from '@/lib/ai/schemas';

export function OutlineClient({
  projectId,
  jobId
}: {
  projectId: string;
  jobId?: string;
}) {
  const router = useRouter();
  const [outline, setOutline] = useState<Outline | null>(null);
  const [status, setStatus] = useState(jobId ? '加载大纲中' : '缺少大纲任务');

  useEffect(() => {
    if (!jobId) {
      return;
    }

    void waitForJob(jobId)
      .then((output) => {
        const outputOutline = output?.outline as Outline | undefined;
        if (outputOutline) {
          setOutline(outputOutline);
          setStatus('');
        }
      })
      .catch((error) => {
        setStatus(error instanceof Error ? error.message : '大纲加载失败');
      });
  }, [jobId]);

  function updateSlideTitle(index: number, title: string) {
    if (!outline) {
      return;
    }

    setOutline({
      ...outline,
      slides: outline.slides.map((slide, slideIndex) =>
        slideIndex === index ? { ...slide, title } : slide
      )
    });
  }

  function updateSlideKeyPoints(index: number, value: string) {
    if (!outline) {
      return;
    }

    setOutline({
      ...outline,
      slides: outline.slides.map((slide, slideIndex) =>
        slideIndex === index
          ? {
              ...slide,
              keyPoints: value
                .split('\n')
                .map((item) => item.trim())
                .filter(Boolean)
            }
          : slide
      )
    });
  }

  async function generateDeck() {
    if (!outline) {
      return;
    }

    setStatus('生成 Deck 中');
    const response = await fetch('/api/ai/deck', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': `deck:${projectId}:${Date.now()}`
      },
      body: JSON.stringify({
        projectId,
        templateId: 'business-report',
        outline
      })
    });
    const payload = await response.json();

    if (!response.ok) {
      setStatus(payload.error?.message ?? 'Deck 生成失败');
      return;
    }

    try {
      const output = await waitForJob(payload.jobId as string);
      const deckId = output?.deckId as string | undefined;

      if (!deckId) {
        setStatus('Deck 任务尚未完成');
        return;
      }

      router.push(`/projects/${projectId}/editor?deckId=${deckId}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Deck 生成失败');
    }
  }

  return (
    <div className="stack">
      <div className="toolbar">
        <div>
          <h1 style={{ margin: 0 }}>确认大纲</h1>
          <p className="status">检查页面结构后生成可编辑 Deck。</p>
        </div>
        <button
          className="button primary"
          data-testid="generate-deck"
          type="button"
          onClick={generateDeck}
          disabled={!outline}
        >
          生成 Deck
        </button>
      </div>

      {status ? <p className="status">{status}</p> : null}

      {outline ? (
        <div className="stack">
          <section className="panel field">
            <label htmlFor="outline-title">标题</label>
            <input
              id="outline-title"
              value={outline.title}
              onChange={(event) => setOutline({ ...outline, title: event.target.value })}
            />
          </section>
          {outline.slides.map((slide, index) => (
            <section className="panel stack" key={slide.id}>
              <div className="field">
                <label htmlFor={`slide-title-${slide.id}`}>第 {index + 1} 页标题</label>
                <input
                  id={`slide-title-${slide.id}`}
                  value={slide.title}
                  onChange={(event) => updateSlideTitle(index, event.target.value)}
                />
              </div>
              <div className="field">
                <label htmlFor={`slide-points-${slide.id}`}>要点</label>
                <textarea
                  id={`slide-points-${slide.id}`}
                  rows={4}
                  value={slide.keyPoints.join('\n')}
                  onChange={(event) => updateSlideKeyPoints(index, event.target.value)}
                />
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </div>
  );
}

async function waitForJob(jobId: string) {
  for (let attempt = 0; attempt < 360; attempt += 1) {
    const response = await fetch(`/api/jobs/${jobId}`);
    const payload = await response.json();

    if (payload.job?.status === 'SUCCEEDED') {
      return payload.job.output as Record<string, unknown>;
    }

    if (payload.job?.status === 'FAILED') {
      throw new Error(formatJobError(payload.job.error?.message));
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error('Job timed out');
}

function formatJobError(message?: string) {
  if (!message) {
    return '任务失败，请稍后重试';
  }

  if (message.includes('AI provider returned invalid Outline JSON')) {
    return 'AI 返回的大纲格式不完整，系统已自动重试但仍未成功。请稍后重试，或换一个更明确的主题。';
  }

  if (message.includes('AI provider failed') || message.includes('fetch failed')) {
    return 'AI 服务暂时不可用，请稍后重试。';
  }

  return message;
}
