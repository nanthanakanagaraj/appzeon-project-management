"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { OverdueBadge, PriorityBadge, StatusBadge } from "@/components/Badge";
import Button from "@/components/Button";
import DataTable from "@/components/DataTable";
import ErrorBanner from "@/components/ErrorBanner";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import SearchBar from "@/components/SearchBar";
import Select from "@/components/Select";
import TaskFormModal from "@/components/TaskFormModal";
import { useAuth } from "@/context/AuthContext";
import api, { getErrorMessage } from "@/lib/api";
import { formatDate, PRIORITY_LABELS, STATUS_LABELS, toOptions } from "@/lib/format";
import useAsync from "@/lib/useAsync";
import styles from "./tasks.module.css";

const PAGE_SIZE = 10;
const SORTS = [
  { value: "-created_at", label: "Newest first" },
  { value: "due_date", label: "Due date (soonest)" },
  { value: "-due_date", label: "Due date (latest)" },
];

export default function TasksPage() {
  const { user } = useAuth();
  const router = useRouter();
  const canCreate = user.role !== "developer";
  const [filters, setFilters] = useState({ q: "", status: "", priority: "", project_id: "", overdue: false, sort: "-created_at" });
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);

  const { data, loading, error, reload } = useAsync(() => api.get("/tasks", {
    params: {
      q: filters.q || undefined, status: filters.status || undefined, priority: filters.priority || undefined,
      project_id: filters.project_id || undefined, overdue: filters.overdue || undefined, sort: filters.sort,
      page, page_size: PAGE_SIZE,
    },
  }).then((r) => r.data), [filters, page]);
  const projects = useAsync(() => api.get("/projects", { params: { page_size: 100 } }).then((r) => r.data.items), []);

  const update = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setFilters((f) => ({ ...f, [key]: value }));
    setPage(1);
  };
  const onSearch = useCallback((v) => { setFilters((f) => ({ ...f, q: v })); setPage(1); }, []);
  const filtered = filters.q || filters.status || filters.priority || filters.project_id || filters.overdue;

  return (
    <>
      <PageHeader
        title={user.role === "developer" ? "My tasks" : "Tasks"}
        subtitle={user.role === "developer" ? "Tasks assigned to you." : user.role === "pm" ? "Tasks in projects you manage." : "All tasks."}
        actions={canCreate && <Button onClick={() => setCreateOpen(true)}>+ New task</Button>}
      />
      <div className="toolbar">
        <SearchBar onSearch={onSearch} placeholder="Search by title" />
        <Select label="Status" value={filters.status} onChange={update("status")} placeholder="All statuses" options={toOptions(STATUS_LABELS)} />
        <Select label="Priority" value={filters.priority} onChange={update("priority")} placeholder="All priorities" options={toOptions(PRIORITY_LABELS)} />
        <Select label="Project" value={filters.project_id} onChange={update("project_id")} placeholder="All projects"
                options={(projects.data || []).map((p) => ({ value: String(p.id), label: p.name }))} />
        <Select label="Sort" value={filters.sort} onChange={update("sort")} options={SORTS} />
        <label className={styles.check}>
          <input type="checkbox" checked={filters.overdue} onChange={update("overdue")} /> Overdue only
        </label>
      </div>
      {error && <ErrorBanner message={getErrorMessage(error)} onRetry={reload} />}
      <DataTable
        loading={loading && !data}
        rows={data?.items}
        onRowClick={(t) => router.push(`/tasks/${t.id}`)}
        emptyTitle="No tasks found"
        emptyMessage={filtered ? "Try different filters." : canCreate ? "Create a task to get started." : "No tasks have been assigned to you yet."}
        columns={[
          { key: "title", header: "Task", render: (t) => <strong>{t.title}</strong> },
          { key: "project", header: "Project", render: (t) => t.project?.name },
          { key: "assignee", header: "Assignee", render: (t) => t.assignee?.name || <span className="muted">Unassigned</span> },
          { key: "priority", header: "Priority", render: (t) => <PriorityBadge priority={t.priority} /> },
          { key: "status", header: "Status", render: (t) => <StatusBadge status={t.status} /> },
          { key: "due_date", header: "Due", render: (t) => (
            <span className={`row ${t.is_overdue ? styles.overdue : ""}`}>{formatDate(t.due_date)} {t.is_overdue && <OverdueBadge />}</span>
          ) },
        ]}
      />
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPageChange={setPage} />}
      <TaskFormModal open={createOpen} onClose={() => setCreateOpen(false)}
                     onSaved={(t) => { setCreateOpen(false); router.push(`/tasks/${t.id}`); }} />
    </>
  );
}
