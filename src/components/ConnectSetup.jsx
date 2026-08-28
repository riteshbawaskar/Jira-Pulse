import React, { useEffect, useState } from 'react';
import { connectWithPAT, startSSO, fetchAppConfig } from '../api/jiraClient.js';

export default function ConnectSetup({ onConnected }) {
  const [appConfig, setAppConfig] = useState(null);
  const [configError, setConfigError] = useState('');
  const [mode, setMode] = useState('pat-cloud'); // 'pat-cloud' | 'pat-server' | 'sso'
  const [baseUrl, setBaseUrl] = useState('');
  const [projectKey, setProjectKey] = useState('');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchAppConfig()
      .then((cfg) => {
        setAppConfig(cfg);
        setMode(cfg.defaultAuthMode || 'pat-cloud');
        setBaseUrl(cfg.jiraBaseUrl || '');
        setProjectKey(cfg.defaultProjectKey || '');
      })
      .catch((err) => setConfigError(err.message));
  }, []);

  const isSSO = mode === 'sso';
  const isCloudPAT = mode === 'pat-cloud';
  const jiraUrlIsFixed = Boolean(appConfig?.jiraBaseUrl);
  const projectKeyIsFixed = Boolean(appConfig?.defaultProjectKey);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      if (isSSO) {
        const { authorizeUrl } = await startSSO({ projectKey });
        window.location.href = authorizeUrl; // hands off to Atlassian's login/SSO
        return;
      }
      const { sessionId, user, baseUrl: connectedUrl, projectKey: connectedKey } = await connectWithPAT({ baseUrl, authMode: mode, email, token, projectKey });
      onConnected({ sessionId, projectKey: connectedKey, user, baseUrl: connectedUrl });
    } catch (err) {
      setError(err.message || 'Connection failed');
    } finally {
      setBusy(false);
    }
  }

  if (!appConfig && !configError) {
    return <div style={styles.wrap}><div style={{ color: 'var(--text-muted)', fontFamily: 'var(--mono)', fontSize: 13 }}>loading configuration…</div></div>;
  }

  return (
    <div style={styles.wrap}>
      <div style={styles.glow} />
      <div style={styles.card}>
        <div style={styles.brand}>
          <span style={styles.dot} />
          <span style={styles.brandText}>PULSE</span>
          <span style={styles.brandSub}>/ jira telemetry</span>
        </div>
        <h1 style={styles.h1}>Connect a project</h1>
        <p style={styles.sub}>
          {jiraUrlIsFixed
            ? <>Connecting to <strong style={{ color: 'var(--text)' }}>{appConfig.jiraBaseUrl}</strong>, set by your deployment config.</>
            : 'Point Pulse at a Jira project. Nothing is fetched until you connect.'}
        </p>

        <div style={styles.tabs}>
          {[
            ['pat-cloud', 'Jira Cloud · Token'],
            ['pat-server', 'Server/DC · PAT'],
            ['sso', 'SSO']
          ].map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              disabled={key === 'sso' && !appConfig?.ssoEnabled}
              style={{
                ...styles.tab,
                ...(mode === key ? styles.tabActive : {}),
                ...(key === 'sso' && !appConfig?.ssoEnabled ? styles.tabDisabled : {})
              }}
              title={key === 'sso' && !appConfig?.ssoEnabled ? 'SSO is not configured for this deployment' : undefined}
            >
              {label}
            </button>
          ))}
        </div>

        <form onSubmit={handleSubmit} style={styles.form}>
          {!isSSO && (
            jiraUrlIsFixed ? (
              <LockedField label="Jira base URL" value={appConfig.jiraBaseUrl} />
            ) : (
              <Field label="Jira base URL" hint="e.g. https://yourteam.atlassian.net">
                <input
                  required
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  placeholder="https://yourteam.atlassian.net"
                  style={styles.input}
                />
              </Field>
            )
          )}

          {projectKeyIsFixed ? (
            <LockedField label="Project key" value={appConfig.defaultProjectKey} />
          ) : (
            <Field label="Project key" hint="e.g. ENG, DEFECT, PLAT">
              <input
                required
                value={projectKey}
                onChange={(e) => setProjectKey(e.target.value.toUpperCase())}
                placeholder="ENG"
                style={styles.input}
              />
            </Field>
          )}

          {isCloudPAT && (
            <Field label="Account email">
              <input
                required
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@company.com"
                style={styles.input}
              />
            </Field>
          )}

          {!isSSO && (
            <Field label={isCloudPAT ? 'API token' : 'Personal access token'} hint={isCloudPAT ? 'Create one under Atlassian account settings' : 'Create one under your profile → PATs'}>
              <input
                required
                type="password"
                value={token}
                onChange={(e) => setToken(e.target.value)}
                placeholder="••••••••••••••••"
                style={styles.input}
              />
            </Field>
          )}

          {isSSO && (
            <p style={styles.note}>
              This deployment is registered for Atlassian OAuth 2.0 SSO. You'll be redirected to
              your organization's login, then straight back here — no client secret ever reaches
              the browser.
            </p>
          )}

          {(error || configError) && <div style={styles.error}>{error || `Couldn't load configuration: ${configError}`}</div>}

          <button type="submit" disabled={busy} style={styles.submit}>
            {busy ? 'Connecting…' : isSSO ? 'Continue with SSO' : 'Connect project'}
          </button>
        </form>
      </div>
    </div>
  );
}

function Field({ label, hint, children }) {
  return (
    <label style={styles.field}>
      <span style={styles.label}>{label}</span>
      {children}
      {hint && <span style={styles.hint}>{hint}</span>}
    </label>
  );
}

function LockedField({ label, value }) {
  return (
    <div style={styles.field}>
      <span style={styles.label}>{label}</span>
      <div style={styles.lockedInput}>
        <span>{value}</span>
        <span style={styles.lockBadge}>set by config</span>
      </div>
    </div>
  );
}

const styles = {
  wrap: {
    minHeight: '100vh',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    overflow: 'hidden',
    padding: 24
  },
  glow: {
    position: 'absolute',
    width: 600,
    height: 600,
    top: -200,
    left: '50%',
    transform: 'translateX(-50%)',
    background: 'radial-gradient(circle, rgba(37,99,235,0.08), transparent 60%)',
    pointerEvents: 'none'
  },
  card: {
    position: 'relative',
    width: 480,
    maxWidth: '100%',
    background: 'var(--surface)',
    border: '1px solid var(--border)',
    borderRadius: 14,
    padding: '32px 32px 28px',
    boxShadow: '0 20px 50px rgba(16, 28, 51, 0.08)',
    animation: 'fade-up 0.4s ease'
  },
  brand: { display: 'flex', alignItems: 'center', gap: 8, marginBottom: 22 },
  dot: { width: 8, height: 8, borderRadius: '50%', background: 'var(--teal)', animation: 'pulse-dot 2s infinite' },
  brandText: { fontFamily: 'var(--mono)', fontWeight: 700, letterSpacing: 3, fontSize: 13 },
  brandSub: { fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-faint)' },
  h1: { fontSize: 24, margin: '0 0 6px', fontWeight: 800, letterSpacing: -0.3 },
  sub: { color: 'var(--text-muted)', fontSize: 14, margin: '0 0 22px', lineHeight: 1.5 },
  tabs: { display: 'flex', gap: 6, marginBottom: 22, background: 'var(--bg)', padding: 4, borderRadius: 10, border: '1px solid var(--border-soft)' },
  tab: { flex: 1, background: 'transparent', border: 'none', color: 'var(--text-muted)', fontSize: 12.5, fontFamily: 'var(--mono)', padding: '8px 6px', borderRadius: 7, cursor: 'pointer' },
  tabActive: { background: 'var(--surface-raised)', color: 'var(--blue)', boxShadow: '0 1px 0 var(--border)' },
  tabDisabled: { opacity: 0.4, cursor: 'not-allowed' },
  form: { display: 'flex', flexDirection: 'column', gap: 16 },
  field: { display: 'flex', flexDirection: 'column', gap: 6 },
  label: { fontSize: 12.5, fontWeight: 600, color: 'var(--text-muted)' },
  hint: { fontSize: 11.5, color: 'var(--text-faint)' },
  input: {
    background: 'var(--bg)',
    border: '1px solid var(--border)',
    borderRadius: 8,
    padding: '10px 12px',
    fontSize: 14,
    color: 'var(--text)',
    outline: 'none'
  },
  lockedInput: {
    display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8,
    background: 'var(--surface-raised)', border: '1px solid var(--border)', borderRadius: 8,
    padding: '10px 12px', fontSize: 14, color: 'var(--text)'
  },
  lockBadge: { fontFamily: 'var(--mono)', fontSize: 10, color: 'var(--text-faint)', whiteSpace: 'nowrap' },
  note: { fontSize: 12, color: 'var(--text-faint)', lineHeight: 1.5, margin: 0 },
  error: { fontSize: 13, color: 'var(--red)', background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.2)', borderRadius: 8, padding: '8px 12px' },
  submit: {
    marginTop: 6,
    background: 'var(--blue)',
    color: '#ffffff',
    border: 'none',
    borderRadius: 9,
    padding: '12px 16px',
    fontWeight: 700,
    fontSize: 14,
    cursor: 'pointer',
    boxShadow: '0 6px 16px rgba(37,99,235,0.25)'
  }
};
