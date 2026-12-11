"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { OverdueBadge, PriorityBadge, ProjectStatusBadge, StatusBadge } from "@/components/Badge";
import Button from "@/components/Button";
import ConfirmDialog from "@/components/ConfirmDialog";
import DataTable from "@/components/DataTable";
import ErrorBanner from "@/components/ErrorBanner";
import NotFoundState from "@/components/NotFoundState";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import ProgressBar from "@/components/ProgressBar";
import ProjectFormModal from "@/components/ProjectFormModal";
import Select from "@/components/Select";
import { SectionSpinner } from "@/components/Spinner";
import TaskFormModal from "@/components/TaskFormModal";
import { useAuth } from "@/context/AuthContext";
import api, { getErrorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import useAsync, { isAccessError } from "@/lib/useAsync";
import styles from "./project.module.css";

export default function ProjectDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const router = useRouter();
  const canManage = user.role === "admin" || user.role === "pm";
  const project = useAsync(() => api.get(`/projects/${id}`).then((r) => r.data), [id]);
  const [taskPage, setTaskPage] = useState(1);
  const tasks = useAsync(
    () => api.get("/tasks", { params: { project_id: id, sort: "due_date", page: taskPage, page_size: 8 } }).then((r) => r.data),
    [id, taskPage]
  );
  const developers = useAsync(
    () => (canManage ? api.get("/users/developers").then((r) => r.data) : Promise.resolve([])),
    [canManage]
  );

  const [editOpen, setEditOpen] = useState(false);
  const [taskOpen, setTaskOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [newMember, setNewMember] = useState("");
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");

  if (project.loading && !project.data) return <SectionSpinner label="Loading project..." />;
  if (project.error && isAccessError(project.error)) return <NotFoundState what="project" backHref="/projects" backLabel="Back to projects" />;
  if (project.error) return <ErrorBanner message={getErrorMessage(project.error)} onRetry={project.reload} />;

  const p = project.data;
  const memberIds = new Set(p.members.map((m) => m.id));
  const candidates = (developers.data || []).filter((d) => !memberIds.has(d.id));
  const progress = p.task_count ? (p.completed_task_count * 100) / p.task_count : 0;

  const run = async (fn) => {
    setBusy(true);
    setActionError("");
    try {
      await fn();
      await Promise.all([project.reload(), tasks.reload()]);
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const addMember = () => newMember && run(async () => {
    await api.post(`/projects/${p.id}/members`, { user_id: Number(newMember) });
    setNewMember("");
  });

  const deleteProject = async () => {
    setBusy(true);
    try {
      await api.delete(`/projects/${p.id}`);
      router.push("/projects");
    } catch (err) {
      setActionError(getErrorMessage(err));
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  return (
    <>
      <PageHeader
        back={<Link href="/projects" className={styles.back}>← Projects</Link>}
        title={p.name}
        subtitle={<ProjectStatusBadge status={p.status} />}
        actions={canManage && (
          <>
            <Button variant="secondary" onClick={() => setEditOpen(true)}>Edit</Button>
            {user.role === "admin" && <Button variant="danger" onClick={() => setConfirmDelete(true)}>Delete</Button>}
          </>
        )}
      />
      <ErrorBanner message={actionError} onClose={() => setActionError("")} />

      <div className={styles.grid}>
        <div className="card">
          <h2 className="card-title">Details</h2>
          <p className={styles.description}>{p.description || <span className="muted">No description.</span>}</p>
          <dl className={styles.meta}>
            <div><dt>Manager</dt><dd>{p.manager?.name || "Unassigned"}</dd></div>
            <div><dt>Start date</dt><dd>{formatDate(p.start_date)}</dd></div>
            <div><dt>End date</dt><dd>{formatDate(p.end_date)}</dd></div>
            <div><dt>Tasks</dt><dd>{p.completed_task_count} of {p.task_count} completed</dd></div>
          </dl>
          <ProgressBar value={progress} label="Project progress" />
        </div>

        <div className="card">
          <h2 className="card-title">Members ({p.members.length})</h2>
          {p.members.length === 0 ? (
            <p className="muted">No developers on this project yet.</p>
          ) : (
            <ul className={styles.members}>
              {p.members.map((m) => (
                <li key={m.id}>
                  <span><strong>{m.name}</strong><br /><span className="muted">{m.email}</span></span>
                  {canManage && (
                    <Button size="sm" variant="ghost" disabled={busy}
                            onClick={() => run(() => api.delete(`/projects/${p.id}/members/${m.id}`))}>Remove</Button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {canManage && (
            <div className={styles.addMember}>
              <Select label="Add developer" value={newMember} onChange={(e) => setNewMember(e.target.value)}
                      placeholder={candidates.length ? "— Choose a developer —" : "No more developers available"}
                      options={candidates.map((d) => ({ value: String(d.id), label: `${d.name} (${d.email})` }))} />
              <Button onClick={addMember} disabled={!newMember} loading={busy}>Add</Button>
            </div>
          )}
        </div>
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <div className={styles.taskHeader}>
          <h2 className="card-title" style={{ margin: 0 }}>Tasks</h2>
          {canManage && <Button size="sm" onClick={() => setTaskOpen(true)}>+ New task</Button>}
        </div>
        {tasks.error && <ErrorBanner message={getErrorMessage(tasks.error)} onRetry={tasks.reload} />}
        <DataTable
          loading={tasks.loading && !tasks.data}
          rows={tasks.data?.items}
          onRowClick={(t) => router.push(`/tasks/${t.id}`)}
          emptyTitle="No tasks in this project"
          emptyMessage={canManage ? "Create a task and assign it to a member." : "No tasks assigned to you here."}
          columns={[
            { key: "title", header: "Task", render: (t) => <strong>{t.title}</strong> },
            { key: "assignee", header: "Assignee", render: (t) => t.assignee?.name || <span className="muted">Unassigned</span> },
            { key: "priority", header: "Priority", render: (t) => <PriorityBadge priority={t.priority} /> },
            { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
            { key: "due", header: "Due", render: (t) => <span className="row">{formatDate(t.due_date)} {t.is_overdue && <OverdueBadge />}</span> },
          ]}
        />
        {tasks.data && <Pagination page={tasks.data.page} pages={tasks.data.pages} total={tasks.data.total}
                                   pageSize={tasks.data.page_size} onPageChange={setTaskPage} />}
      </div>

      <ProjectFormModal open={editOpen} project={p} limited={user.role === "pm"} onClose={() => setEditOpen(false)}
                        onSaved={() => { setEditOpen(false); project.reload(); }} />
      <TaskFormModal open={taskOpen} projectId={p.id} onClose={() => setTaskOpen(false)}
                     onSaved={() => { setTaskOpen(false); tasks.reload(); project.reload(); }} />
      <ConfirmDialog open={confirmDelete} title="Delete project?" danger loading={busy} confirmLabel="Delete project"
                     message={`"${p.name}" and all of its ${p.task_count} tasks, comments and history will be permanently deleted.`}
                     onConfirm={deleteProject} onCancel={() => setConfirmDelete(false)} />
    </>
  );
}
