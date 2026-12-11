"use client";

import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { PRIORITY_LABELS, STATUS_LABELS } from "@/lib/format";
import EmptyState from "./EmptyState";
import styles from "./Charts.module.css";

const STATUS_COLORS = { pending: "#c9b79d", in_progress: "#c8792c", in_review: "#e3b75c", completed: "#5b4632" };
const PRIORITY_COLORS = { low: "#d8c6a8", medium: "#e3b75c", high: "#c8792c", critical: "#7a3b1d" };

export function ChartCard({ title, children }) {
  return (
    <div className="card">
      <h2 className="card-title">{title}</h2>
      {children}
    </div>
  );
}

const NoData = () => <EmptyState title="No data yet" message="Charts appear once tasks exist." />;

export function StatusPieChart({ data = [] }) {
  const rows = data.filter((d) => d.count > 0).map((d) => ({ ...d, name: STATUS_LABELS[d.label] }));
  if (!rows.length) return <NoData />;
  return (
    <div className={styles.chart}>
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={rows} dataKey="count" nameKey="name" innerRadius="50%" outerRadius="80%" paddingAngle={2}>
            {rows.map((r) => <Cell key={r.label} fill={STATUS_COLORS[r.label]} />)}
          </Pie>
          <Tooltip />
          <Legend verticalAlign="bottom" height={36} />
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function PriorityBarChart({ data = [] }) {
  if (!data.some((d) => d.count > 0)) return <NoData />;
  const rows = data.map((d) => ({ ...d, name: PRIORITY_LABELS[d.label] }));
  return (
    <div className={styles.chart}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" vertical={false} />
          <XAxis dataKey="name" tickLine={false} />
          <YAxis allowDecimals={false} tickLine={false} />
          <Tooltip cursor={{ fill: "rgba(200,121,44,0.08)" }} />
          <Bar dataKey="count" name="Tasks" radius={[6, 6, 0, 0]}>
            {rows.map((r) => <Cell key={r.label} fill={PRIORITY_COLORS[r.label]} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function ProjectProgressChart({ data = [] }) {
  if (!data.length) return <NoData />;
  const rows = data.map((p) => ({ name: p.name.length > 18 ? `${p.name.slice(0, 17)}…` : p.name,
                                  Completed: p.completed, Remaining: p.total - p.completed }));
  return (
    <div className={styles.chartTall}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} layout="vertical" margin={{ top: 8, right: 16, left: 8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" horizontal={false} />
          <XAxis type="number" allowDecimals={false} tickLine={false} />
          <YAxis type="category" dataKey="name" width={130} tickLine={false} />
          <Tooltip cursor={{ fill: "rgba(200,121,44,0.08)" }} />
          <Legend />
          <Bar dataKey="Completed" stackId="a" fill="#5b4632" />
          <Bar dataKey="Remaining" stackId="a" fill="#f4d9a0" radius={[0, 6, 6, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
