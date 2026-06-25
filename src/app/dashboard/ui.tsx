'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { createPptxImportIdempotencyKey } from '@/lib/import/idempotency';

type Project = {
  id: string;
  title: string;
  status: string;
  currentDeckId: string | null;
  updatedAt: string;
};

export function DashboardClient() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [status, setStatus] = useState('加载中');
  const [deletingProjectId, setDeletingProjectId] = useState<string | null>(null);
  const [isImporting, setIsImporting] = useState(false);

  useEffect(() => {
    void fetch('/api/projects')
      .then((response) => response.json())
      .then((payload) => {
        setProjects(payload.items ?? []);
        setStatus('');
      })
      .catch((error) => {
        setStatus(error instanceof Error ? error.message : '加载失败');
      });
  }, []);

  async function deleteProject(project: Project) {
    if (!window.confirm(`确定删除项目“${project.title}”？删除后项目列表中将不再显示。`)) {
      return;
    }

    setDeletingProjectId(project.id);
    setStatus('');

    try {
      const response = await fetch(`/api/projects/${project.id}`, {
        method: 'DELETE'
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error?.message ?? '删除失败');
      }

      setProjects((items) => items.filter((item) => item.id !== project.id));
      setStatus('项目已删除');
    } catch (error) {
      setStatus(error instanceof Error ? error.message : '删除失败');
    } finally {
      setDeletingProjectId(null);
    }
  }

  async function importPptx(file: File | null) {
    if (!file) {
      return;
    }

    setIsImporting(true);
    setStatus('正在导入 PPTX');

    try {
      const formData = new FormData();
      formData.set('file', file);
      formData.set('title', file.name.replace(/\.pptx$/i, ''));
      formData.set('templateId', 'business-report');

      const response = await fetch('/api/import/pptx', {
        method: 'POST',
        headers: {
          'idempotency-key': createPptxImportIdempotencyKey(file)
        },
        body: formData
      });
      const payload = await response.json();

      if (!response.ok) {
        throw new Error(payload.error?.message ?? 'PPTX 导入失败');
      }

      setStatus('正在解析 PPTX');
      const output = await waitForJob(payload.jobId as string);
      const deckId = output?.deckId as string | undefined;
      const projectId = payload.project?.id as string | undefined;

      if (!deckId || !projectId) {
        throw new Error('PPTX 导入任务尚未完成');
      }

      router.push(`/projects/${projectId}/editor?deckId=${deckId}`);
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'PPTX 导入失败');
    } finally {
      setIsImporting(false);
    }
  }

  return (
    <div>
      <div className="toolbar">
        <div>
          <h1 style={{ margin: 0 }}>项目列表</h1>
          <p className="status">查看生成项目并继续编辑。</p>
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <label className="button" htmlFor="pptx-import">
            {isImporting ? '导入中' : '导入 PPTX'}
          </label>
          <input
            accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
            data-testid="import-pptx"
            disabled={isImporting}
            id="pptx-import"
            onChange={(event) => {
              void importPptx(event.target.files?.[0] ?? null);
              event.target.value = '';
            }}
            style={{ display: 'none' }}
            type="file"
          />
          <Link className="button primary" href="/projects/new">
            新建项目
          </Link>
        </div>
      </div>

      {status ? <p className="status">{status}</p> : null}

      <div className="stack">
        {projects.map((project) => (
          <section className="panel" key={project.id}>
            <div className="toolbar" style={{ marginBottom: 0 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 20 }}>{project.title}</h2>
                <p className="status">
                  {project.status} · {new Date(project.updatedAt).toLocaleString()}
                </p>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <Link
                  className="button"
                  href={
                    project.currentDeckId
                      ? `/projects/${project.id}/editor?deckId=${project.currentDeckId}`
                      : `/projects/${project.id}/outline`
                  }
                >
                  打开
                </Link>
                <button
                  className="button danger"
                  data-testid="delete-project"
                  disabled={deletingProjectId === project.id}
                  onClick={() => void deleteProject(project)}
                  type="button"
                >
                  {deletingProjectId === project.id ? '删除中' : '删除'}
                </button>
              </div>
            </div>
          </section>
        ))}
        {!projects.length && !status ? (
          <section className="panel">
            <p className="status">还没有项目。</p>
          </section>
        ) : null}
      </div>
    </div>
  );
}

async function waitForJob(jobId: string) {
  for (let attempt = 0; attempt < 120; attempt += 1) {
    const response = await fetch(`/api/jobs/${jobId}`);
    const payload = await response.json();
    const job = payload.job;

    if (!response.ok || !job) {
      throw new Error(payload.error?.message ?? '任务查询失败');
    }

    if (job.status === 'SUCCEEDED') {
      return job.output as Record<string, unknown> | null;
    }

    if (job.status === 'FAILED') {
      throw new Error(job.error?.message ?? '任务执行失败');
    }

    await new Promise((resolve) => setTimeout(resolve, 1000));
  }

  throw new Error('任务处理超时');
}
