import Link from 'next/link';

export default function HomePage() {
  return (
    <main
      style={{
        minHeight: '100vh',
        display: 'grid',
        placeItems: 'center',
        padding: 24
      }}
    >
      <section style={{ width: 'min(720px, 100%)' }}>
        <p style={{ margin: '0 0 8px', color: '#2563eb', fontWeight: 700 }}>
          AI PPT MVP
        </p>
        <h1 style={{ margin: 0, fontSize: 40, lineHeight: 1.15 }}>
          在线生成 PPT 的 MVP 闭环已就绪
        </h1>
        <p style={{ color: '#475569', fontSize: 18, lineHeight: 1.7 }}>
          当前实现围绕 Deck JSON 事实源，打通主题/资料输入、大纲确认、AI 生成、在线编辑、自动保存，以及 PPTX/PDF 导出。
        </p>
        <Link className="button primary" href="/dashboard">
          进入项目列表
        </Link>
      </section>
    </main>
  );
}
