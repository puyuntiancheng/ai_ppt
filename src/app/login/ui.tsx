'use client';

import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { FormEvent, useMemo, useState } from 'react';

type AuthMode = 'login' | 'register';

export function LoginClient() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const callbackUrl = useMemo(
    () => searchParams.get('callbackUrl') || '/dashboard',
    [searchParams]
  );
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [status, setStatus] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitting(true);
    setStatus(mode === 'login' ? '正在登录' : '正在注册');

    try {
      if (mode === 'register') {
        const registerResponse = await fetch('/api/auth/register', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ email, name: name || undefined, password })
        });
        const registerPayload = await registerResponse.json().catch(() => ({}));

        if (!registerResponse.ok) {
          setStatus(registerPayload.error?.message ?? '注册失败');
          return;
        }
      }

      const result = await signIn('credentials', {
        email,
        password,
        redirect: false,
        callbackUrl
      });

      if (!result || result.error) {
        setStatus('邮箱或密码不正确');
        return;
      }

      router.push(result.url ?? callbackUrl);
      router.refresh();
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="auth-shell">
      <form className="auth-card stack" onSubmit={handleSubmit}>
        <div>
          <strong>AI PPT MVP</strong>
          <h1>{mode === 'login' ? '登录' : '注册账号'}</h1>
        </div>

        <div className="auth-tabs" role="tablist" aria-label="认证方式">
          <button
            aria-selected={mode === 'login'}
            className={mode === 'login' ? 'active' : ''}
            data-testid="auth-login-tab"
            role="tab"
            type="button"
            onClick={() => setMode('login')}
          >
            登录
          </button>
          <button
            aria-selected={mode === 'register'}
            className={mode === 'register' ? 'active' : ''}
            data-testid="auth-register-tab"
            role="tab"
            type="button"
            onClick={() => setMode('register')}
          >
            注册
          </button>
        </div>

        <div className="field">
          <label htmlFor="email">邮箱</label>
          <input
            autoComplete="email"
            data-testid="auth-email"
            id="email"
            required
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </div>

        {mode === 'register' ? (
          <div className="field">
            <label htmlFor="name">姓名</label>
            <input
              autoComplete="name"
              data-testid="auth-name"
              id="name"
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </div>
        ) : null}

        <div className="field">
          <label htmlFor="password">密码</label>
          <input
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            data-testid="auth-password"
            id="password"
            minLength={8}
            required
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </div>

        <button
          className="button primary"
          data-testid="auth-submit"
          disabled={submitting}
          type="submit"
        >
          {mode === 'login' ? '登录' : '注册并登录'}
        </button>
        {status ? <p className="status">{status}</p> : null}
      </form>
    </main>
  );
}
