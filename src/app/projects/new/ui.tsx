'use client';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';

export function NewProjectClient() {
  const router = useRouter();
  const [title, setTitle] = useState('新能源汽车行业趋势分析');
  const [topic, setTopic] = useState('新能源汽车行业趋势分析');
  const [templateId, setTemplateId] = useState('business-report');
  const [documentFile, setDocumentFile] = useState<File | null>(null);
  const [status, setStatus] = useState('');

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus('创建项目中');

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
      setStatus('上传并解析资料中');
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
        setStatus('解析资料中');
        try {
          await waitForJob(uploadPayload.parseJobId);
        } catch (error) {
          setStatus(error instanceof Error ? error.message : '资料解析失败');
          return;
        }
      }

      assetIds.push(uploadPayload.asset.id);
    }

    setStatus('生成大纲中');
    const outlineResponse = await fetch('/api/ai/outline', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': `outline:${projectPayload.project.id}:${Date.now()}`
      },
      body: JSON.stringify({
        projectId: projectPayload.project.id,
        topic,
        pageCount: 10,
        language: 'zh-CN',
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
  }

  return (
    <form className="stack" data-testid="new-project-form" onSubmit={handleSubmit}>
      <div>
        <h1 style={{ margin: 0 }}>新建项目</h1>
        <p className="status">输入主题，选择模板，可附加 TXT/PDF/DOCX 资料。</p>
      </div>

      <div className="panel stack">
        <div className="field">
          <label htmlFor="title">项目标题</label>
          <input
            data-testid="project-title"
            id="title"
            value={title}
            onChange={(event) => setTitle(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="topic">生成主题</label>
          <textarea
            data-testid="project-topic"
            id="topic"
            rows={3}
            value={topic}
            onChange={(event) => setTopic(event.target.value)}
          />
        </div>
        <div className="field">
          <label htmlFor="template">模板</label>
          <select
            data-testid="project-template"
            id="template"
            value={templateId}
            onChange={(event) => setTemplateId(event.target.value)}
          >
            <option value="business-report">商务汇报</option>
            <option value="product-proposal">产品方案</option>
            <option value="education-course">教育课件</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="document">资料文件</label>
          <input
            data-testid="project-document"
            id="document"
            type="file"
            accept=".txt,.pdf,.docx,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={(event) => setDocumentFile(event.target.files?.[0] ?? null)}
          />
        </div>
        <div className="toolbar" style={{ marginBottom: 0 }}>
          <button className="button primary" data-testid="generate-outline" type="submit">
            生成大纲
          </button>
          <span className="status">{status}</span>
        </div>
      </div>
    </form>
  );
}

async function waitForJob(jobId: string) {
  for (let attempt = 0; attempt < 360; attempt += 1) {
    const response = await fetch(`/api/jobs/${jobId}`);
    const payload = await response.json();

    if (payload.job?.status === 'SUCCEEDED') {
      return payload.job.output;
    }

    if (payload.job?.status === 'FAILED') {
      throw new Error(payload.job.error?.message ?? 'Job failed');
    }

    await new Promise((resolve) => setTimeout(resolve, 500));
  }

  throw new Error('Job timed out');
}
