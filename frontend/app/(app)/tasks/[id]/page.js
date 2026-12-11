"use client";

import { useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import ActivityList from "@/components/ActivityList";
import { OverdueBadge, PriorityBadge, StatusBadge } from "@/components/Badge";
import Button from "@/components/Button";
import ConfirmDialog from "@/components/ConfirmDialog";
import EmptyState from "@/components/EmptyState";
import ErrorBanner from "@/components/ErrorBanner";
import NotFoundState from "@/components/NotFoundState";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import { SectionSpinner } from "@/components/Spinner";
import TaskFormModal from "@/components/TaskFormModal";
import Textarea from "@/components/Textarea";
import { useAuth } from "@/context/AuthContext";
import api, { getErrorMessage } from "@/lib/api";
import { formatDate, formatDateTime } from "@/lib/format";
import useAsync, { isAccessError } from "@/lib/useAsync";
import styles from "./task.module.css";

/** Mirrors the backend rules: developers move between pending/in_progress/in_review only. */
function allowedActions(role, status) {
  if (role === "developer") {
    if (status === "completed") return [];
    return [
      status !== "in_progress" && { to: "in_progress", label: status === "in_review" ? "Back to in progress" : "Start work", variant: "primary" },
      status !== "in_review" && { to: "in_review", label: "Submit for review", variant: "success" },
      status !== "pending" && { to: "pending", label: "Move to pending", variant: "ghost" },
    ].filter(Boolean);
  }
  const all = {
    pending: [{ to: "in_progress", label: "Start", variant: "primary" }],
    in_progress: [{ to: "in_review", label: "Move to review", variant: "secondary" }, { to: "completed", label: "Mark completed", variant: "success" }],
    in_review: [{ to: "completed", label: "Approve", variant: "success" }, { to: "in_progress", label: "Send back", variant: "secondary" }],
    completed: [{ to: "in_progress", label: "Reopen", variant: "secondary" }],
  };
  return [...all[status], ...(status !== "pending" ? [{ to: "pending", label: "Reset to pending", variant: "ghost" }] : [])];
}

export default function TaskDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();
  const router = useRouter();
  const canManage = user.role !== "developer";

  const task = useAsync(() => api.get(`/tasks/${id}`).then((r) => r.data), [id]);
  const [commentPage, setCommentPage] = useState(1);
  const [activityPage, setActivityPage] = useState(1);
  const comments = useAsync(() => api.get(`/tasks/${id}/comments`, { params: { page: commentPage, page_size: 10 } }).then((r) => r.data), [id, commentPage]);
  const activity = useAsync(() => api.get(`/tasks/${id}/activity`, { params: { page: activityPage, page_size: 10 } }).then((r) => r.data), [id, activityPage]);

  const [busy, setBusy] = useState(null);
  const [actionError, setActionError] = useState("");
  const [editOpen, setEditOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [comment, setComment] = useState("");
  const [commentError, setCommentError] = useState("");

  if (task.loading && !task.data) return <SectionSpinner label="Loading task..." />;
  if (task.error && isAccessError(task.error)) return <NotFoundState what="task" backHref="/tasks" backLabel="Back to tasks" />;
  if (task.error) return <ErrorBanner message={getErrorMessage(task.error)} onRetry={task.reload} />;

  const t = task.data;
  const refreshAll = () => Promise.all([task.reload(), activity.reload(), comments.reload()]);

  const changeStatus = async (to) => {
    setBusy(to);
    setActionError("");
    try {
      await api.patch(`/tasks/${t.id}/status`, { status: to });
      setActivityPage(1);
      await refreshAll();
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const addComment = async (e) => {
    e.preventDefault();
    if (!comment.trim()) {
      setCommentError("Comment cannot be empty");
      return;
    }
    if (comment.length > 2000) {
      setCommentError("Comment must be 2000 characters or fewer");
      return;
    }
    setBusy("comment");
    setCommentError("");
    try {
      await api.post(`/tasks/${t.id}/comments`, { body: comment.trim() });
      setComment("");
      setCommentPage(comments.data?.pages && comments.data.total % 10 === 0 ? comments.data.pages + 1 : comments.data?.pages || 1);
      await Promise.all([comments.reload(), activity.reload()]);
    } catch (err) {
      setCommentError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const deleteTask = async () => {
    setBusy("delete");
    try {
      await api.delete(`/tasks/${t.id}`);
      router.push("/tasks");
    } catch (err) {
      setActionError(getErrorMessage(err));
      setBusy(null);
      setConfirmDelete(false);
    }
  };

  const actions = allowedActions(user.role, t.status);

  return (
    <>
      <PageHeader
        back={<Link href="/tasks" className={styles.back}>← Tasks</Link>}
        title={t.title}
        subtitle={<span className="row"><StatusBadge status={t.status} /><PriorityBadge priority={t.priority} />{t.is_overdue && <OverdueBadge />}</span>}
        actions={canManage && (
          <>
            <Button variant="secondary" onClick={() => setEditOpen(true)}>Edit / Reassign</Button>
            <Button variant="danger" onClick={() => setConfirmDelete(true)}>Delete</Button>
          </>
        )}
      />
      <ErrorBanner message={actionError} onClose={() => setActionError("")} />

      <div className={styles.grid}>
        <div className="stack">
          <div className="card">
            <h2 className="card-title">Description</h2>
            <p className={styles.description}>{t.description || <span className="muted">No description.</span>}</p>
          </div>

          <div className="card">
            <h2 className="card-title">Comments {comments.data ? `(${comments.data.total})` : ""}</h2>
            {comments.error && <ErrorBanner message={getErrorMessage(comments.error)} onRetry={comments.reload} />}
            {comments.loading && !comments.data ? <SectionSpinner /> : comments.data?.items.length ? (
              <ul className={styles.comments}>
                {comments.data.items.map((c) => (
                  <li key={c.id} className={c.user.id === user.id ? styles.mine : ""}>
                    <div className={styles.commentHead}>
                      <strong>{c.user.name}</strong>
                      <span className="muted">{c.user.role === "pm" ? "Project Manager" : c.user.role === "admin" ? "Admin" : "Developer"} · {formatDateTime(c.created_at)}</span>
                    </div>
                    <p>{c.body}</p>
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState title="No comments yet" message="Start the conversation below." />
            )}
            {comments.data && <Pagination page={comments.data.page} pages={comments.data.pages} total={comments.data.total}
                                           pageSize={comments.data.page_size} onPageChange={setCommentPage} />}
            <form className={styles.commentForm} onSubmit={addComment} noValidate>
              <Textarea label="Add a comment" value={comment} rows={3} maxLength={2000} error={commentError}
                        placeholder={canManage ? "Reply to the developer..." : "Share a progress update..."}
                        onChange={(e) => { setComment(e.target.value); setCommentError(""); }} />
              <div><Button type="submit" loading={busy === "comment"}>Post comment</Button></div>
            </form>
          </div>
        </div>

        <div className="stack">
          <div className="card">
            <h2 className="card-title">Status</h2>
            {actions.length ? (
              <div className={styles.actions}>
                {actions.map((a) => (
                  <Button key={a.to} variant={a.variant} loading={busy === a.to} disabled={Boolean(busy)} onClick={() => changeStatus(a.to)}>
                    {a.label}
                  </Button>
                ))}
              </div>
            ) : (
              <p className="muted">This task is completed. Only a project manager can reopen it.</p>
            )}
          </div>

          <div className="card">
            <h2 className="card-title">Details</h2>
            <dl className={styles.meta}>
              <div><dt>Task ID</dt><dd>#{t.id}</dd></div>
              <div><dt>Project</dt><dd><Link href={`/projects/${t.project_id}`}>{t.project?.name}</Link></dd></div>
              <div><dt>Assignee</dt><dd>{t.assignee?.name || "Unassigned"}</dd></div>
              <div><dt>Priority</dt><dd><PriorityBadge priority={t.priority} /></dd></div>
              <div><dt>Start date</dt><dd>{formatDate(t.start_date)}</dd></div>
              <div><dt>Due date</dt><dd className={t.is_overdue ? styles.overdue : ""}>{formatDate(t.due_date)}</dd></div>
              <div><dt>Created</dt><dd>{formatDateTime(t.created_at)}</dd></div>
              <div><dt>Updated</dt><dd>{formatDateTime(t.updated_at)}</dd></div>
            </dl>
          </div>

          <div className="card">
            <h2 className="card-title">Activity history</h2>
            {activity.error && <ErrorBanner message={getErrorMessage(activity.error)} onRetry={activity.reload} />}
            {activity.loading && !activity.data ? <SectionSpinner /> : <ActivityList items={activity.data?.items || []} />}
            {activity.data && <Pagination page={activity.data.page} pages={activity.data.pages} total={activity.data.total}
                                           pageSize={activity.data.page_size} onPageChange={setActivityPage} />}
          </div>
        </div>
      </div>

      <TaskFormModal open={editOpen} task={t} onClose={() => setEditOpen(false)}
                     onSaved={() => { setEditOpen(false); refreshAll(); }} />
      <ConfirmDialog open={confirmDelete} title="Delete task?" danger confirmLabel="Delete task" loading={busy === "delete"}
                     message={`"${t.title}" with its comments and history will be permanently deleted.`}
                     onConfirm={deleteTask} onCancel={() => setConfirmDelete(false)} />
    </>
  );
}
