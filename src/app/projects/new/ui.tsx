'use client';

import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { FormEvent, useState } from 'react';
import { builtinTemplates } from '@/lib/templates';

export function NewProjectClient() {
  const router = useRouter();
  const [title, setTitle] = useState('新能源汽车行业趋势分析');
  const [topic, setTopic] = useState('新能源汽车行业趋势分析');
  const [templateId, setTemplateId] = useState('business-report');
  const [pageCount, setPageCount] = useState(10);
  const [audience, setAudience] = useState('管理层');
  const [tone, setTone] = useState('专业、简洁');
  const [language, setLanguage] = useState<'zh-CN' | 'en-US'>('zh-CN');
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [status, setStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setStatus('正在创建项目');

    try {
      const projectResponse = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, templateId })
      });
      const projectPayload = await projectResponse.json();

      if (!projectResponse.ok) {
        setStatus(projectPayload.error?.message ?? '创建项目失败');
        return;
      }

      const assetIds: string[] = [];
      if (documentFile) {
        setStatus('正在上传并解析资料');
        const formData = new FormData();
        formData.set('projectId', projectPayload.project.id);
        formData.set('type', 'DOCUMENT');
        formData.set('file', documentFile);
        const uploadResponse = await fetch('/api/assets/upload', {
          method: 'POST',
          body: formData
        });
        const uploadPayload = await uploadResponse.json();

        if (!uploadResponse.ok) {
          setStatus(uploadPayload.error?.message ?? '资料上传失败');
          return;
        }
        if (uploadPayload.parseJobId) {
          setStatus('正在解析资料');
          await waitForJob(uploadPayload.parseJobId);
        }
        assetIds.push(uploadPayload.asset.id);
      }

      setStatus('正在生成大纲');
      const outlineResponse = await fetch('/api/ai/outline', {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'idempotency-key': `outline:${projectPayload.project.id}:${Date.now()}`
        },
        body: JSON.stringify({
          projectId: projectPayload.project.id,
          topic,
          pageCount,
          audience: audience || undefined,
          tone: tone || undefined,
          language,
          assetIds
        })
      });
      const outlinePayload = await outlineResponse.json();

      if (!outlineResponse.ok) {
        setStatus(outlinePayload.error?.message ?? '大纲生成失败');
        return;
      }

      router.push(
        `/projects/${projectPayload.project.id}/outline?jobId=${outlinePayload.jobId}`
      );
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '创建失败，请稍后重试');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form className="creation-workbench" data-testid="new-project-form" onSubmit={handleSubmit}>
      <header className="creation-heading">
        <div>
          <h1>创建演示文稿</h1>
          <p className="status">输入主题或上传资料，生成可编辑的大纲与幻灯片。</p>
        </div>
        <button className="button primary" data-testid="generate-outline" disabled={submitting} type="submit">
          {submitting ? '处理中' : '生成大纲'}
        </button>
      </header>

      <section className="panel creation-inputs">
        <div className="field">
          <label htmlFor="title">项目标题</label>
          <input data-testid="project-title" id="title" required value={title} onChange={(event) => setTitle(event.target.value)} />
        </div>
        <div className="field creation-topic">
          <label htmlFor="topic">想要制作什么内容</label>
          <textarea data-testid="project-topic" id="topic" required rows={5} value={topic} onChange={(event) => setTopic(event.target.value)} />
        </div>
        <div className="creation-settings">
          <div className="field">
            <label htmlFor="page-count">页数</label>
            <input id="page-count" max={20} min={4} type="number" value={pageCount} onChange={(event) => setPageCount(Number(event.target.value))} />
          </div>
          <div className="field">
            <label htmlFor="audience">受众</label>
            <input id="audience" value={audience} onChange={(event) => setAudience(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="tone">语气</label>
            <input id="tone" value={tone} onChange={(event) => setTone(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="language">语言</label>
            <select id="language" value={language} onChange={(event) => setLanguage(event.target.value as 'zh-CN' | 'en-US')}>
              <option value="zh-CN">中文</option>
              <option value="en-US">English</option>
            </select>
          </div>
        </div>
        <div className="field">
          <label htmlFor="document">参考资料</label>
          <input data-testid="project-document" id="document" type="file" accept=".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document" onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)} />
        </div>
      </section>

      <section className="creation-template-section" aria-labelledby="template-heading">
        <div className="creation-section-heading">
          <h2 id="template-heading">选择模板</h2>
          <span>{builtinTemplates.length} 套模板</span>
        </div>
        <div className="template-gallery">
          {builtinTemplates.map((template) => (
            <label className={`template-choice${templateId === template.id ? ' active' : ''}`} key={template.id}>
              <input checked={templateId === template.id} data-testid={`project-template-${template.id}`} name="template" type="radio" value={template.id} onChange={() => setTemplateId(template.id)} />
              <div className="template-choice-preview" style={{ backgroundColor: template.theme.backgroundColor }}>
                {template.artwork ? (
                  <Image alt="" fill sizes="(max-width: 900px) 100vw, 33vw" src={template.artwork.path} unoptimized />
                ) : null}
                <span style={{ backgroundColor: template.theme.primaryColor }} />
              </div>
              <strong>{template.name}</strong>
              <small>{template.category}</small>
            </label>
          ))}
        </div>
      </section>

      <footer className="creation-footer">
        <span className="status" role="status">{status}</span>
        <button className="button primary" disabled={submitting} type="submit">
          {submitting ? '处理中' : '生成大纲'}
        </button>
      </footer>
    </form>
  );
}

async function waitForJob(jobId: string) {
  for (let attempt = 0; attempt < 360; attempt += 1) {
    const response = await fetch(`/api/jobs/${jobId}`);
    const payload = await response.json();
    if (payload.job?.status === 'SUCCEEDED') return payload.job.output;
    if (payload.job?.status === 'FAILED') throw new Error(payload.job.error?.message ?? '任务失败');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('任务超时');
}
