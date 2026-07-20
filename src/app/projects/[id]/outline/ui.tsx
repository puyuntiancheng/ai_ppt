'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import { outlineSchema, type Outline, type OutlineSlide } from '@/lib/ai/schemas';
import { createId } from '@/lib/deck/utils';
import { slideLayoutSchema, type SlideLayout } from '@/lib/deck/schema';
import { builtinTemplates } from '@/lib/templates';

export function OutlineClient({ projectId, jobId }: { projectId: string; jobId?: string }) {
  const router = useRouter();
  const [outline, setOutline] = useState<Outline | null>(null);
  const [templateId, setTemplateId] = useState('business-report');
  const [status, setStatus] = useState(jobId ? '正在加载大纲' : '正在恢复大纲');
  const [initialized, setInitialized] = useState(false);
  const [generating, setGenerating] = useState(false);
  const saveSequence = useRef(0);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        if (jobId) await waitForJob(jobId);
        const response = await fetch(`/api/projects/${projectId}`);
        const payload = await response.json();
        if (!response.ok) throw new Error(payload.error?.message ?? '项目加载失败');
        if (!cancelled) {
          setOutline(payload.project.outline ?? null);
          setTemplateId(payload.project.templateId ?? 'business-report');
          setStatus(payload.project.outline ? '大纲已加载' : '该项目还没有可编辑的大纲');
          setInitialized(true);
        }
      } catch (error) {
        if (!cancelled) setStatus(error instanceof Error ? error.message : '大纲加载失败');
      }
    })();
    return () => { cancelled = true; };
  }, [jobId, projectId]);

  useEffect(() => {
    if (!initialized || !outline) return;
    const sequence = ++saveSequence.current;
    setStatus('大纲有修改，等待保存');
    const timer = setTimeout(() => {
      void persistProjectOutline(projectId, outline, templateId).then((saved) => {
        if (sequence === saveSequence.current) setStatus(saved ? '大纲已保存' : '大纲保存失败');
      });
    }, 500);
    return () => clearTimeout(timer);
  }, [initialized, outline, projectId, templateId]);

  const validation = useMemo(() => validateOutline(outline), [outline]);

  function updateSlide(index: number, patch: Partial<OutlineSlide>) {
    if (!outline) return;
    setOutline({
      ...outline,
      slides: outline.slides.map((slide, slideIndex) =>
        slideIndex === index ? { ...slide, ...patch } : slide
      )
    });
  }

  function addSlide(afterIndex = outline?.slides.length ?? 0) {
    if (!outline || outline.slides.length >= 20) return;
    const slide: OutlineSlide = {
      id: createId('outline_slide'),
      title: '新页面',
      purpose: '说明本页的核心内容',
      keyPoints: ['核心要点一', '核心要点二'],
      layoutHint: 'title-body'
    };
    const slides = [...outline.slides];
    slides.splice(afterIndex, 0, slide);
    setOutline({ ...outline, slides });
  }

  function duplicateSlide(index: number) {
    if (!outline || outline.slides.length >= 20) return;
    const source = outline.slides[index];
    const slides = [...outline.slides];
    slides.splice(index + 1, 0, { ...source, id: createId('outline_slide'), title: `${source.title} 副本` });
    setOutline({ ...outline, slides });
  }

  function deleteSlide(index: number) {
    if (!outline || outline.slides.length <= 4) return;
    setOutline({ ...outline, slides: outline.slides.filter((_, slideIndex) => slideIndex !== index) });
  }

  function moveSlide(index: number, offset: -1 | 1) {
    if (!outline) return;
    const target = index + offset;
    if (target < 0 || target >= outline.slides.length) return;
    const slides = [...outline.slides];
    [slides[index], slides[target]] = [slides[target], slides[index]];
    setOutline({ ...outline, slides });
  }

  async function generateDeck() {
    if (!outline || validation) return;
    setGenerating(true);
    setStatus('正在保存大纲');
    if (!(await persistProjectOutline(projectId, outline, templateId))) {
      setStatus('大纲保存失败，请重试');
      setGenerating(false);
      return;
    }
    setStatus('正在生成演示文稿');
    const response = await fetch('/api/ai/deck', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': `deck:${projectId}:${Date.now()}`
      },
      body: JSON.stringify({ projectId, templateId, outline })
    });
    const payload = await response.json();
    if (!response.ok) {
      setStatus(payload.error?.message ?? '演示文稿生成失败');
      setGenerating(false);
      return;
    }
    try {
      const output = await waitForJob(payload.jobId);
      if (!output?.deckId) throw new Error('生成任务未返回 Deck');
      router.push(`/projects/${projectId}/editor?deckId=${output.deckId}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '演示文稿生成失败');
      setGenerating(false);
    }
  }

  return (
    <div className="outline-workbench">
      <header className="outline-toolbar">
        <div>
          <h1>确认大纲</h1>
          <p className="status" role="status">{status}</p>
        </div>
        <div className="outline-toolbar-actions">
          <span>{outline?.slides.length ?? 0} 页</span>
          <button className="button" disabled={!outline || outline.slides.length >= 20} onClick={() => addSlide()} type="button">新增页面</button>
          <button className="button primary" data-testid="generate-deck" disabled={!outline || Boolean(validation) || generating} onClick={generateDeck} type="button">
            {generating ? '生成中' : '生成演示文稿'}
          </button>
        </div>
      </header>

      {validation ? <p className="outline-validation" role="alert">{validation}</p> : null}

      {outline ? (
        <div className="outline-layout">
          <aside className="outline-settings panel">
            <div className="field">
              <label htmlFor="outline-title">演示文稿标题</label>
              <input id="outline-title" value={outline.title} onChange={(event) => setOutline({ ...outline, title: event.target.value })} />
            </div>
            <div className="field">
              <label htmlFor="outline-template">模板</label>
              <select id="outline-template" value={templateId} onChange={(event) => setTemplateId(event.target.value)}>
                {builtinTemplates.map((template) => <option key={template.id} value={template.id}>{template.name}</option>)}
              </select>
            </div>
            <p className="status">大纲修改会自动保存。生成后仍可在编辑器切换模板。</p>
          </aside>

          <main className="outline-pages">
            {outline.slides.map((slide, index) => (
              <article className="outline-page" data-testid="outline-slide" key={slide.id}>
                <header>
                  <span className="outline-page-number">{String(index + 1).padStart(2, '0')}</span>
                  <strong>{slide.title || '未命名页面'}</strong>
                  <div className="outline-page-actions">
                    <button aria-label="上移页面" disabled={index === 0} onClick={() => moveSlide(index, -1)} title="上移" type="button">↑</button>
                    <button aria-label="下移页面" disabled={index === outline.slides.length - 1} onClick={() => moveSlide(index, 1)} title="下移" type="button">↓</button>
                    <button onClick={() => duplicateSlide(index)} type="button">复制</button>
                    <button disabled={outline.slides.length <= 4} onClick={() => deleteSlide(index)} type="button">删除</button>
                  </div>
                </header>
                <div className="outline-page-fields">
                  <div className="field">
                    <label htmlFor={`slide-title-${slide.id}`}>页面标题</label>
                    <input id={`slide-title-${slide.id}`} value={slide.title} onChange={(event) => updateSlide(index, { title: event.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor={`slide-purpose-${slide.id}`}>页面目的</label>
                    <input id={`slide-purpose-${slide.id}`} value={slide.purpose} onChange={(event) => updateSlide(index, { purpose: event.target.value })} />
                  </div>
                  <div className="field">
                    <label htmlFor={`slide-layout-${slide.id}`}>页面类型</label>
                    <select id={`slide-layout-${slide.id}`} value={slide.layoutHint} onChange={(event) => updateSlide(index, { layoutHint: event.target.value as SlideLayout })}>
                      {slideLayoutSchema.options.map((layout) => <option key={layout} value={layout}>{layoutLabel(layout)}</option>)}
                    </select>
                  </div>
                  <div className="field outline-points-field">
                    <label htmlFor={`slide-points-${slide.id}`}>要点（每行一项）</label>
                    <textarea id={`slide-points-${slide.id}`} rows={4} value={slide.keyPoints.join('\n')} onChange={(event) => updateSlide(index, { keyPoints: event.target.value.split('\n').map((item) => item.trim()).filter(Boolean).slice(0, 5) })} />
                  </div>
                </div>
              </article>
            ))}
          </main>
        </div>
      ) : null}
    </div>
  );
}

function validateOutline(outline: Outline | null) {
  if (!outline) return '大纲尚未加载';
  if (outline.slides.length < 4 || outline.slides.length > 20) return '大纲需要包含 4 至 20 页';
  const parsed = outlineSchema.safeParse(outline);
  if (parsed.success) return '';
  return '请确保标题、页面目的完整，每页包含 2 至 5 个要点';
}

function layoutLabel(layout: SlideLayout) {
  return ({ cover: '封面', section: '章节页', 'title-body': '标题正文', summary: '总结', 'two-column': '双栏', 'image-text': '图文', quote: '引用', blank: '空白' } as Record<SlideLayout, string>)[layout];
}

async function persistProjectOutline(
  projectId: string,
  outline: Outline,
  templateId: string
) {
  const response = await fetch(`/api/projects/${projectId}/outline`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ outline, templateId })
  });
  return response.ok;
}

async function waitForJob(jobId: string) {
  for (let attempt = 0; attempt < 360; attempt += 1) {
    const response = await fetch(`/api/jobs/${jobId}`);
    const payload = await response.json();
    if (payload.job?.status === 'SUCCEEDED') return payload.job.output as Record<string, unknown>;
    if (payload.job?.status === 'FAILED') throw new Error(payload.job.error?.message ?? '生成任务失败');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('生成任务超时');
}
