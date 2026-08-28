import React, { useMemo } from 'react';

export default function SummaryCards({ issues, defects }) {
  const stats = useMemo(() => {
    const open = issues.filter((i) => i.statusCategory !== 'Done').length;
    const inProgress = issues.filter((i) => i.statusCategory === 'In Progress').length;
    const done = issues.filter((i) => i.statusCategory === 'Done').length;
    const openDefects = defects.filter((d) => d.statusCategory !== 'Done').length;
    const criticalDefects = defects.filter((d) => d.statusCategory !== 'Done' && (d.priority === 'Highest' || d.priority === 'High')).length;
    return [
      { label: 'Total issues', value: issues.length, accent: 'var(--blue)' },
      { label: 'Open', value: open, accent: 'var(--blue)' },
      { label: 'In progress', value: inProgress, accent: 'var(--amber)' },
      { label: 'Done', value: done, accent: 'var(--teal)' },
      { label: 'Open defects', value: openDefects, accent: 'var(--red)' },
      { label: 'Critical defects', value: criticalDefects, accent: 'var(--red)', emphasize: criticalDefects > 0 }
    ];
  }, [issues, defects]);

  return (
    <div style={grid}>
      {stats.map((s) => (
        <div key={s.label} style={{ ...card, ...(s.emphasize ? { borderColor: 'rgba(220,38,38,0.35)', background: 'rgba(220,38,38,0.03)' } : {}) }}>
          <div style={{ ...dot, background: s.accent }} />
          <div style={value}>{s.value}</div>
          <div style={label}>{s.label}</div>
        </div>
      ))}
    </div>
  );
}

const grid = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 12 };
const card = {
  background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12,
  padding: '16px 16px 14px', position: 'relative', animation: 'fade-up 0.35s ease'
};
const dot = { width: 6, height: 6, borderRadius: '50%', position: 'absolute', top: 16, right: 16 };
const value = { fontFamily: 'var(--mono)', fontSize: 28, fontWeight: 700, lineHeight: 1 };
const label = { fontSize: 12, color: 'var(--text-muted)', marginTop: 6 };
