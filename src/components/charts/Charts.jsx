import React, { useMemo } from 'react';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip,
  BarChart, Bar, XAxis, YAxis, CartesianGrid,
  LineChart, Line, Legend
} from 'recharts';

const CATEGORY_COLOR = {
  'To Do': '#2563eb',
  'In Progress': '#b5720a',
  'Done': '#047857'
};
const PRIORITY_COLOR = {
  Highest: '#dc2626', High: '#b5720a', Medium: '#2563eb', Low: '#047857', Lowest: '#94a3ba', Unset: '#94a3ba'
};

const tooltipStyle = {
  background: '#ffffff', border: '1px solid #dde5f2', borderRadius: 8,
  fontSize: 12, fontFamily: 'var(--mono)', color: '#101c33',
  boxShadow: '0 8px 24px rgba(16, 28, 51, 0.12)'
};

function Panel({ title, subtitle, children }) {
  return (
    <div style={panelStyle}>
      <div style={{ marginBottom: 10 }}>
        <div style={{ fontSize: 13, fontWeight: 700 }}>{title}</div>
        {subtitle && <div style={{ fontSize: 11.5, color: 'var(--text-faint)', fontFamily: 'var(--mono)' }}>{subtitle}</div>}
      </div>
      <div style={{ width: '100%', height: 220 }}>{children}</div>
    </div>
  );
}

export function StatusDonut({ issues }) {
  const data = useMemo(() => {
    const counts = {};
    issues.forEach((i) => { counts[i.statusCategory] = (counts[i.statusCategory] || 0) + 1; });
    return Object.entries(counts).map(([name, value]) => ({ name, value }));
  }, [issues]);

  return (
    <Panel title="Status distribution" subtitle={`${issues.length} issues`}>
      <ResponsiveContainer>
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={80} paddingAngle={3}>
            {data.map((d, i) => <Cell key={i} fill={CATEGORY_COLOR[d.name] || '#94a3ba'} stroke="none" />)}
          </Pie>
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'var(--mono)' }} />
        </PieChart>
      </ResponsiveContainer>
    </Panel>
  );
}

export function PriorityBars({ issues }) {
  const data = useMemo(() => {
    const order = ['Highest', 'High', 'Medium', 'Low', 'Lowest', 'Unset'];
    const counts = {};
    issues.forEach((i) => { counts[i.priority] = (counts[i.priority] || 0) + 1; });
    return order.filter((p) => counts[p]).map((p) => ({ name: p, value: counts[p] }));
  }, [issues]);

  return (
    <Panel title="Open work by priority" subtitle="excludes done">
      <ResponsiveContainer>
        <BarChart data={data} barSize={28}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e8eef8" vertical={false} />
          <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#5b6b84' }} axisLine={{ stroke: '#dde5f2' }} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5b6b84' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(37,99,235,0.05)' }} />
          <Bar dataKey="value" radius={[4, 4, 0, 0]}>
            {data.map((d, i) => <Cell key={i} fill={PRIORITY_COLOR[d.name] || '#94a3ba'} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </Panel>
  );
}

export function DefectTrend({ defects }) {
  const data = useMemo(() => {
    const days = {};
    const now = new Date();
    for (let i = 13; i >= 0; i--) {
      const d = new Date(now); d.setDate(d.getDate() - i);
      const key = d.toISOString().slice(0, 10);
      days[key] = { date: key.slice(5), opened: 0, resolved: 0 };
    }
    defects.forEach((d) => {
      const createdKey = d.created?.slice(0, 10);
      const resolvedKey = d.resolved?.slice(0, 10);
      if (createdKey && days[createdKey]) days[createdKey].opened += 1;
      if (resolvedKey && days[resolvedKey]) days[resolvedKey].resolved += 1;
    });
    return Object.values(days);
  }, [defects]);

  return (
    <Panel title="Defect trend" subtitle="last 14 days, opened vs resolved">
      <ResponsiveContainer>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e8eef8" vertical={false} />
          <XAxis dataKey="date" tick={{ fontSize: 10, fill: '#5b6b84' }} axisLine={{ stroke: '#dde5f2' }} tickLine={false} />
          <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: '#5b6b84' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} />
          <Legend wrapperStyle={{ fontSize: 11, fontFamily: 'var(--mono)' }} />
          <Line type="monotone" dataKey="opened" stroke="#dc2626" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="resolved" stroke="#047857" strokeWidth={2} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </Panel>
  );
}

export function LabelBars({ issues }) {
  const data = useMemo(() => {
    const counts = {};
    issues.forEach((i) => (i.labels.length ? i.labels : ['(none)']).forEach((l) => {
      counts[l] = (counts[l] || 0) + 1;
    }));
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, value]) => ({ name, value }));
  }, [issues]);

  return (
    <Panel title="Top labels" subtitle="by issue count">
      <ResponsiveContainer>
        <BarChart data={data} layout="vertical" margin={{ left: 10 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#e8eef8" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fill: '#5b6b84' }} axisLine={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={90} tick={{ fontSize: 11, fill: '#5b6b84' }} axisLine={false} tickLine={false} />
          <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'rgba(37,99,235,0.05)' }} />
          <Bar dataKey="value" radius={[0, 4, 4, 0]} fill="#6d28d9" />
        </BarChart>
      </ResponsiveContainer>
    </Panel>
  );
}

const panelStyle = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 12,
  padding: 16
};
