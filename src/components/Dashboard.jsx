import React, { useCallback, useEffect, useRef, useState } from 'react';
import { fetchProjectSnapshot, normalizeIssue, disconnect, fetchAppConfig } from '../api/jiraClient.js';
import SummaryCards from './SummaryCards.jsx';
import { StatusDonut, PriorityBars, DefectTrend, LabelBars } from './charts/Charts.jsx';
import FilterBar from './FilterBar.jsx';
import DefectTable from './DefectTable.jsx';

const REFRESH_OPTIONS = [
  { label: '15s', value: 15 },
  { label: '30s', value: 30 },
  { label: '60s', value: 60 },
  { label: 'Off', value: 0 }
];

export default function Dashboard({ session, onDisconnect }) {
  const [issues, setIssues] = useState([]);
  const [defects, setDefects] = useState([]);
  const [status, setStatus] = useState('loading'); // loading | ready | error | refreshing
  const [error, setError] = useState('');
  const [loadMs, setLoadMs] = useState(null);
  const [lastFetched, setLastFetched] = useState(null);
  const [refreshSecs, setRefreshSecs] = useState(30);
  const [countdown, setCountdown] = useState(refreshSecs);

  // Default poll interval is a static setting too — pulled from config on mount.
  useEffect(() => {
    fetchAppConfig().then((cfg) => {
      if (cfg.refreshIntervalDefault !== undefined) setRefreshSecs(cfg.refreshIntervalDefault);
    }).catch(() => {});
  }, []);
  const [filters, setFilters] = useState({ search: '', status: '', priority: '', labels: [], groupBy: 'status' });

  const timerRef = useRef(null);

  const load = useCallback(async (isBackground) => {
    setStatus(isBackground ? 'refreshing' : 'loading');
    setError('');
    const startedAt = performance.now();
    try {
      const snapshot = await fetchProjectSnapshot(session.sessionId, session.projectKey);
      setIssues(snapshot.allIssues.map(normalizeIssue));
      setDefects(snapshot.defects.map(normalizeIssue));
      setLoadMs(Math.round(performance.now() - startedAt));
      setLastFetched(new Date());
      setStatus('ready');
      setCountdown(refreshSecs);
    } catch (err) {
      setError(err.message || 'Failed to fetch from Jira');
      setStatus('error');
    }
  }, [session, refreshSecs]);

  useEffect(() => { load(false); }, [load]);

  // Real-time-ish refresh loop: countdown ticks every second, refetches on 0.
  useEffect(() => {
    if (refreshSecs === 0) return;
    setCountdown(refreshSecs);
    timerRef.current = setInterval(() => {
      setCountdown((c) => {
        if (c <= 1) {
          load(true);
          return refreshSecs;
        }
        return c - 1;
      });
    }, 1000);
    return () => clearInterval(timerRef.current);
  }, [refreshSecs, load]);

  return (
    <div style={page}>
      <header style={topbar}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span style={{ ...liveDot, background: status === 'error' ? 'var(--red)' : 'var(--teal)' }} />
          <span style={brand}>PULSE</span>
          <span style={projTag}>{session.projectKey}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
          <div style={waveWrap} aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <span key={i} style={{ ...waveBar, animationDelay: `${i * 0.12}s`, opacity: status === 'refreshing' ? 1 : 0.35 }} />
            ))}
          </div>

          <StatusLine status={status} loadMs={loadMs} lastFetched={lastFetched} countdown={countdown} refreshSecs={refreshSecs} />

          <select
            value={refreshSecs}
            onChange={(e) => setRefreshSecs(Number(e.target.value))}
            style={refreshSelect}
            title="Auto-refresh interval"
          >
            {REFRESH_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label === 'Off' ? 'Live: off' : `Live: ${o.label}`}</option>)}
          </select>

          <button style={ghostBtn} onClick={() => load(true)}>Refresh now</button>
          <button style={dangerBtn} onClick={() => { disconnect(session.sessionId); onDisconnect(); }}>Disconnect</button>
        </div>
      </header>

      <main style={content}>
        {status === 'error' && (
          <div style={errorBanner}>Couldn't refresh from Jira: {error}</div>
        )}

        {status === 'loading' ? (
          <LoadingState />
        ) : (
          <>
            <SummaryCards issues={issues} defects={defects} />

            <div style={chartGrid}>
              <StatusDonut issues={issues} />
              <PriorityBars issues={issues.filter((i) => i.statusCategory !== 'Done')} />
              <DefectTrend defects={defects} />
              <LabelBars issues={defects} />
            </div>

            <FilterBar defects={defects} filters={filters} setFilters={setFilters} />
            <DefectTable defects={defects} filters={filters} baseUrl={session.baseUrl} />
          </>
        )}
      </main>
    </div>
  );
}

function StatusLine({ status, loadMs, lastFetched, countdown, refreshSecs }) {
  if (status === 'loading') return <span style={statusText}>fetching…</span>;
  if (status === 'error') return <span style={{ ...statusText, color: 'var(--red)' }}>connection error</span>;
  return (
    <span style={statusText}>
      {status === 'refreshing' ? 'refreshing…' : `loaded in ${loadMs}ms`}
      {lastFetched && <> · {lastFetched.toLocaleTimeString()}</>}
      {refreshSecs > 0 && status === 'ready' && <> · next in {countdown}s</>}
    </span>
  );
}

function LoadingState() {
  return (
    <div style={loadingWrap}>
      <div style={{ display: 'flex', gap: 4 }}>
        {[0, 1, 2, 3, 4].map((i) => (
          <span key={i} style={{ ...waveBar, height: 28, animationDelay: `${i * 0.1}s` }} />
        ))}
      </div>
      <div style={{ color: 'var(--text-muted)', fontSize: 13, fontFamily: 'var(--mono)' }}>
        fetching issues &amp; defects in parallel…
      </div>
    </div>
  );
}

const page = { minHeight: '100vh' };
const topbar = {
  position: 'sticky', top: 0, zIndex: 5, display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  padding: '14px 24px', background: 'rgba(255,255,255,0.85)', backdropFilter: 'blur(8px)', borderBottom: '1px solid var(--border)'
};
const liveDot = { width: 8, height: 8, borderRadius: '50%', animation: 'pulse-dot 2s infinite' };
const brand = { fontFamily: 'var(--mono)', fontWeight: 700, letterSpacing: 3, fontSize: 13 };
const projTag = { fontFamily: 'var(--mono)', fontSize: 11.5, background: 'var(--surface-raised)', border: '1px solid var(--border)', borderRadius: 6, padding: '3px 8px', color: 'var(--text-muted)' };
const waveWrap = { display: 'flex', gap: 3, alignItems: 'center', height: 16 };
const waveBar = { width: 3, height: 14, background: 'var(--blue)', borderRadius: 2, animation: 'waveform 1s ease-in-out infinite' };
const statusText = { fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--text-muted)', whiteSpace: 'nowrap' };
const refreshSelect = { background: 'var(--surface-raised)', border: '1px solid var(--border)', borderRadius: 7, padding: '6px 8px', fontSize: 12, fontFamily: 'var(--mono)', color: 'var(--text-muted)' };
const ghostBtn = { background: 'transparent', border: '1px solid var(--border)', borderRadius: 7, padding: '7px 12px', fontSize: 12.5, color: 'var(--text)', cursor: 'pointer' };
const dangerBtn = { background: 'transparent', border: '1px solid rgba(220,38,38,0.3)', borderRadius: 7, padding: '7px 12px', fontSize: 12.5, color: 'var(--red)', cursor: 'pointer' };
const content = { padding: 24, display: 'flex', flexDirection: 'column', gap: 16, maxWidth: 1400, margin: '0 auto' };
const chartGrid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 12 };
const errorBanner = { background: 'rgba(220,38,38,0.06)', border: '1px solid rgba(220,38,38,0.25)', color: 'var(--red)', borderRadius: 10, padding: '10px 14px', fontSize: 13 };
const loadingWrap = { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, padding: '80px 0' };
