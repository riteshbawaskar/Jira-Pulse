import React, { useMemo } from 'react';

export default function FilterBar({ defects, filters, setFilters }) {
  const allLabels = useMemo(() => {
    const set = new Set();
    defects.forEach((d) => d.labels.forEach((l) => set.add(l)));
    return Array.from(set).sort();
  }, [defects]);

  const allStatuses = useMemo(() => Array.from(new Set(defects.map((d) => d.status))).sort(), [defects]);
  const allPriorities = ['Highest', 'High', 'Medium', 'Low', 'Lowest'];

  function toggleLabel(label) {
    setFilters((f) => ({
      ...f,
      labels: f.labels.includes(label) ? f.labels.filter((l) => l !== label) : [...f.labels, label]
    }));
  }

  return (
    <div style={wrap}>
      <input
        placeholder="Search defects by key or summary…"
        value={filters.search}
        onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value }))}
        style={search}
      />

      <select value={filters.status} onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value }))} style={select}>
        <option value="">All statuses</option>
        {allStatuses.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>

      <select value={filters.priority} onChange={(e) => setFilters((f) => ({ ...f, priority: e.target.value }))} style={select}>
        <option value="">All priorities</option>
        {allPriorities.map((p) => <option key={p} value={p}>{p}</option>)}
      </select>

      <select value={filters.groupBy} onChange={(e) => setFilters((f) => ({ ...f, groupBy: e.target.value }))} style={select}>
        <option value="none">No grouping</option>
        <option value="status">Group by status</option>
        <option value="priority">Group by priority</option>
        <option value="label">Group by label</option>
        <option value="assignee">Group by assignee</option>
      </select>

      {allLabels.length > 0 && (
        <div style={labelRow}>
          {allLabels.map((l) => (
            <button
              key={l}
              onClick={() => toggleLabel(l)}
              style={{ ...chip, ...(filters.labels.includes(l) ? chipActive : {}) }}
            >
              {l}
            </button>
          ))}
          {filters.labels.length > 0 && (
            <button onClick={() => setFilters((f) => ({ ...f, labels: [] }))} style={clearChip}>clear labels</button>
          )}
        </div>
      )}
    </div>
  );
}

const wrap = { display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', padding: '14px 16px', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12 };
const search = { flex: '1 1 220px', background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 12px', fontSize: 13.5, color: 'var(--text)', outline: 'none' };
const select = { background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 8, padding: '9px 10px', fontSize: 13, color: 'var(--text-muted)' };
const labelRow = { display: 'flex', flexWrap: 'wrap', gap: 6, width: '100%', marginTop: 2 };
const chip = { fontFamily: 'var(--mono)', fontSize: 11, background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-muted)', borderRadius: 999, padding: '5px 10px', cursor: 'pointer' };
const chipActive = { background: 'var(--blue-soft)', borderColor: 'var(--blue)', color: 'var(--blue)' };
const clearChip = { ...chip, color: 'var(--red)', borderColor: 'transparent' };
