import Link from 'next/link';

export function AppFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="stack">
          <strong>AI PPT MVP</strong>
          <Link href="/dashboard">项目列表</Link>
          <Link href="/projects/new">新建项目</Link>
        </div>
      </aside>
      <main className="app-main">{children}</main>
    </div>
  );
}
