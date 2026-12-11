"use client";

import { useState } from "react";
import Link from "next/link";
import ActivityList from "@/components/ActivityList";
import { OverdueBadge, PriorityBadge, StatusBadge } from "@/components/Badge";
import Button from "@/components/Button";
import { ChartCard, PriorityBarChart, ProjectProgressChart, StatusPieChart } from "@/components/Charts";
import DataTable from "@/components/DataTable";
import ErrorBanner from "@/components/ErrorBanner";
import PageHeader from "@/components/PageHeader";
import { SectionSpinner } from "@/components/Spinner";
import StatCard from "@/components/StatCard";
import { useAuth } from "@/context/AuthContext";
import api, { getErrorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import useAsync from "@/lib/useAsync";
import styles from "./dashboard.module.css";

async function loadDashboard(role) {
  const requests = [api.get("/dashboard/stats"), api.get("/activity/recent", { params: { limit: 10 } })];
  if (role === "pm") requests.push(api.get("/tasks", { params: { status: "in_review", sort: "due_date", page_size: 10 } }));
  if (role === "developer") requests.push(api.get("/tasks", { params: { sort: "due_date", page_size: 50 } }));
  const [stats, activity, tasks] = await Promise.all(requests);
  return { stats: stats.data, activity: activity.data, tasks: tasks?.data.items || [] };
}

export default function DashboardPage() {
  const { user } = useAuth();
  const { data, loading, error, reload } = useAsync(() => loadDashboard(user.role), [user.role]);
  const [busyId, setBusyId] = useState(null);
  const [actionError, setActionError] = useState("");

  const review = async (task, status) => {
    setBusyId(task.id);
    setActionError("");
    try {
      await api.patch(`/tasks/${task.id}/status`, { status });
      await reload();
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  };

  const title = { admin: "Admin dashboard", pm: "Project manager dashboard", developer: "My dashboard" }[user.role];

  if (loading && !data) return (<><PageHeader title={title} /><SectionSpinner label="Loading dashboard..." /></>);
  if (error && !data) return (<><PageHeader title={title} /><ErrorBanner message={getErrorMessage(error)} onRetry={reload} /></>);

  const { stats: s, activity, tasks } = data;
  const upcoming = tasks.filter((t) => t.status !== "completed").slice(0, 8);

  return (
    <>
      <PageHeader title={title} subtitle={`Welcome back, ${user.name.split(" ")[0]}. Figures are live from the database.`}
                  actions={<Button variant="secondary" size="sm" onClick={reload} loading={loading}>Refresh</Button>} />
      <ErrorBanner message={actionError} onClose={() => setActionError("")} />

      <div className="grid-stats">
        {user.role === "admin" && <StatCard label="Total users" value={s.total_users} hint={`${s.users_by_role.map((r) => `${r.count} ${r.label}`).join(" · ")}`} tone="info" />}
        <StatCard label={user.role === "developer" ? "My projects" : "Projects"} value={s.total_projects} tone="primary" />
        <StatCard label={user.role === "developer" ? "My tasks" : "Total tasks"} value={s.total_tasks} tone="grey" />
        {user.role !== "admin" && <StatCard label="Pending" value={s.pending} tone="grey" />}
        <StatCard label="In progress" value={s.in_progress} tone="info" />
        {user.role !== "admin" && <StatCard label="In review" value={s.in_review} tone="warning" />}
        <StatCard label="Completed" value={s.completed} tone="success" />
        <StatCard label="Completion" value={`${s.completion_rate}%`} hint={`${s.completed} of ${s.total_tasks} tasks`} tone="success" />
        <StatCard label="Overdue" value={s.overdue} hint="Past due, not completed" tone="danger" />
      </div>

      <div className={styles.charts}>
        <ChartCard title="Tasks by status"><StatusPieChart data={s.tasks_by_status} /></ChartCard>
        <ChartCard title="Tasks by priority"><PriorityBarChart data={s.tasks_by_priority} /></ChartCard>
      </div>

      {user.role === "pm" && (
        <div className="card" style={{ marginTop: 16 }}>
          <h2 className="card-title">Awaiting review</h2>
          <DataTable
            rows={tasks}
            emptyTitle="Nothing to review"
            emptyMessage="Tasks submitted for review by developers appear here."
            columns={[
              { key: "title", header: "Task", render: (t) => <Link href={`/tasks/${t.id}`}>{t.title}</Link> },
              { key: "project", header: "Project", render: (t) => t.project?.name },
              { key: "assignee", header: "Developer", render: (t) => t.assignee?.name || "—" },
              { key: "due_date", header: "Due", render: (t) => <span className={t.is_overdue ? styles.overdue : ""}>{formatDate(t.due_date)}</span> },
              { key: "actions", header: "Review", render: (t) => (
                <div className="row">
                  <Button size="sm" variant="success" loading={busyId === t.id} onClick={() => review(t, "completed")}>Approve</Button>
                  <Button size="sm" variant="secondary" disabled={busyId === t.id} onClick={() => review(t, "in_progress")}>Send back</Button>
                </div>
              ) },
            ]}
          />
        </div>
      )}

      {user.role === "developer" && (
        <div className="card" style={{ marginTop: 16 }}>
          <h2 className="card-title">My upcoming deadlines</h2>
          <DataTable
            rows={upcoming}
            onRowClick={(t) => (window.location.href = `/tasks/${t.id}`)}
            emptyTitle="All caught up"
            emptyMessage="You have no open tasks."
            columns={[
              { key: "title", header: "Task", render: (t) => <Link href={`/tasks/${t.id}`}>{t.title}</Link> },
              { key: "project", header: "Project", render: (t) => t.project?.name },
              { key: "priority", header: "Priority", render: (t) => <PriorityBadge priority={t.priority} /> },
              { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
              { key: "due_date", header: "Due", render: (t) => (
                <span className={`row ${t.is_overdue ? styles.overdue : ""}`}>{formatDate(t.due_date)} {t.is_overdue && <OverdueBadge />}</span>
              ) },
            ]}
          />
        </div>
      )}

      <div className={styles.bottom}>
        {user.role !== "developer" && (
          <ChartCard title="Project progress"><ProjectProgressChart data={s.project_progress} /></ChartCard>
        )}
        <div className="card">
          <h2 className="card-title">Recent activity</h2>
          <ActivityList items={activity} showTask />
        </div>
      </div>
    </>
  );
}
