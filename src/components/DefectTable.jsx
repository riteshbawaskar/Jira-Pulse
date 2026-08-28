import React, { useMemo, useState } from 'react';

const PRIORITY_COLOR = { Highest: '#dc2626', High: '#b5720a', Medium: '#2563eb', Low: '#047857', Lowest: '#94a3ba' };
const STATUS_COLOR = { 'To Do': '#2563eb', 'In Progress': '#b5720a', 'Done': '#047857' };

export default function DefectTable({ defects, filters, baseUrl }) {
  const filtered = useMemo(() => {
    const q = filters.search.trim().toLowerCase();
    return defects.filter((d) => {
      if (q && !(`${d.key} ${d.summary}`.toLowerCase().includes(q))) return false;
      if (filters.status && d.status !== filters.status) return false;
      if (filters.priority && d.priority !== filters.priority) return false;
      if (filters.labels.length && !filters.labels.some((l) => d.labels.includes(l))) return false;
      return true;
    });
  }, [defects, filters]);

  const groups = useMemo(() => {
    if (filters.groupBy === 'none') return [{ key: null, items: filtered }];
    const map = new Map();
    filtered.forEach((d) => {
      const keys = filters.groupBy === 'label' ? (d.labels.length ? d.labels : ['(none)']) : [d[filters.groupBy]];
      keys.forEach((k) => {
        if (!map.has(k)) map.set(k, []);
        map.get(k).push(d);
      });
    });
    return Array.from(map.entries())
      .sort((a, b) => b[1].length - a[1].length)
      .map(([key, items]) => ({ key, items }));
  }, [filtered, filters.groupBy]);

  return (
    <div style={wrap}>
      <div style={header}>
        <span style={{ fontWeight: 700, fontSize: 13 }}>Defects</span>
        <span style={{ fontFamily: 'var(--mono)', fontSize: 12, color: 'var(--text-faint)' }}>{filtered.length} of {defects.length}</span>
      </div>

      {filtered.length === 0 && <div style={empty}>No defects match the current filters.</div>}

      {groups.map((g) => (
        <div key={g.key || 'all'}>
          {g.key !== null && (
            <div style={groupHeader}>{g.key} <span style={{ color: 'var(--text-faint)', fontWeight: 400 }}>({g.items.length})</span></div>
          )}
          <table style={table}>
            {g.key === groups[0].key && (
              <thead>
                <tr>
                  {['Key', 'Summary', 'Status', 'Priority', 'Labels', 'Assignee', 'Updated'].map((h) => (
                    <th key={h} style={th}>{h}</th>
                  ))}
                </tr>
              </thead>
            )}
            <tbody>
              {g.items.map((d) => (
                <tr key={d.key} style={tr}>
                  <td style={{ ...td, fontFamily: 'var(--mono)' }}>
                    <a href={baseUrl ? `${baseUrl}/browse/${d.key}` : '#'} target="_blank" rel="noreferrer" style={{ color: 'var(--blue)', textDecoration: 'none' }}>{d.key}</a>
                  </td>
                  <td style={{ ...td, maxWidth: 320 }}>{d.summary}</td>
                  <td style={td}><Badge text={d.status} color={STATUS_COLOR[d.statusCategory] || '#94a3ba'} /></td>
                  <td style={td}><Badge text={d.priority} color={PRIORITY_COLOR[d.priority] || '#94a3ba'} /></td>
                  <td style={td}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      {d.labels.slice(0, 3).map((l) => <span key={l} style={miniChip}>{l}</span>)}
                    </div>
                  </td>
                  <td style={{ ...td, color: 'var(--text-muted)' }}>{d.assignee}</td>
                  <td style={{ ...td, color: 'var(--text-faint)', fontFamily: 'var(--mono)', fontSize: 11.5 }}>
                    {d.updated ? new Date(d.updated).toLocaleDateString() : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

function Badge({ text, color }) {
  return (
    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12, color: 'var(--text)' }}>
      <span style={{ width: 6, height: 6, borderRadius: '50%', background: color }} />
      {text}
    </span>
  );
}

const wrap = { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' };
const header = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '14px 16px', borderBottom: '1px solid var(--border-soft)' };
const empty = { padding: '32px 16px', textAlign: 'center', color: 'var(--text-faint)', fontSize: 13 };
const groupHeader = { padding: '10px 16px', fontSize: 12, fontFamily: 'var(--mono)', fontWeight: 700, color: 'var(--text-muted)', background: 'var(--bg)', borderBottom: '1px solid var(--border-soft)' };
const table = { width: '100%', borderCollapse: 'collapse' };
const th = { textAlign: 'left', fontSize: 11, textTransform: 'uppercase', letterSpacing: 0.5, color: 'var(--text-faint)', padding: '10px 16px', borderBottom: '1px solid var(--border-soft)' };
const tr = { borderBottom: '1px solid var(--border-soft)' };
const td = { padding: '10px 16px', fontSize: 13, verticalAlign: 'top' };
const miniChip = { fontSize: 10.5, fontFamily: 'var(--mono)', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 999, padding: '2px 7px', color: 'var(--text-muted)' };
