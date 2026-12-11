"use client";

import { useCallback, useState } from "react";
import { useRouter } from "next/navigation";
import { ProjectStatusBadge } from "@/components/Badge";
import Button from "@/components/Button";
import DataTable from "@/components/DataTable";
import ErrorBanner from "@/components/ErrorBanner";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import ProgressBar from "@/components/ProgressBar";
import ProjectFormModal from "@/components/ProjectFormModal";
import SearchBar from "@/components/SearchBar";
import Select from "@/components/Select";
import { useAuth } from "@/context/AuthContext";
import api, { getErrorMessage } from "@/lib/api";
import { formatDate, PROJECT_STATUS_LABELS, toOptions } from "@/lib/format";
import useAsync from "@/lib/useAsync";

const PAGE_SIZE = 10;

export default function ProjectsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("");
  const [page, setPage] = useState(1);
  const [createOpen, setCreateOpen] = useState(false);
  const { data, loading, error, reload } = useAsync(
    () => api.get("/projects", { params: { q: q || undefined, status: status || undefined, page, page_size: PAGE_SIZE } }).then((r) => r.data),
    [q, status, page]
  );
  const onSearch = useCallback((v) => { setQ(v); setPage(1); }, []);
  const isAdmin = user.role === "admin";

  return (
    <>
      <PageHeader
        title="Projects"
        subtitle={isAdmin ? "All projects across the organisation." : user.role === "pm" ? "Projects you manage." : "Projects you are part of."}
        actions={isAdmin && <Button onClick={() => setCreateOpen(true)}>+ New project</Button>}
      />
      <div className="toolbar">
        <SearchBar onSearch={onSearch} placeholder="Search projects by name" />
        <Select label="Status" value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}
                placeholder="All statuses" options={toOptions(PROJECT_STATUS_LABELS)} />
      </div>
      {error && <ErrorBanner message={getErrorMessage(error)} onRetry={reload} />}
      <DataTable
        loading={loading && !data}
        rows={data?.items}
        onRowClick={(p) => router.push(`/projects/${p.id}`)}
        emptyTitle="No projects found"
        emptyMessage={q || status ? "Try a different search or filter." : isAdmin ? "Create your first project to get started." : "You have not been added to any projects yet."}
        emptyAction={isAdmin && !q && !status && <Button onClick={() => setCreateOpen(true)}>+ New project</Button>}
        columns={[
          { key: "name", header: "Project", render: (p) => <strong>{p.name}</strong> },
          { key: "status", header: "Status", render: (p) => <ProjectStatusBadge status={p.status} /> },
          { key: "manager", header: "Manager", render: (p) => p.manager?.name || <span className="muted">Unassigned</span> },
          { key: "members", header: "Members", render: (p) => p.members.length, align: "center" },
          { key: "progress", header: "Progress", render: (p) => (
            <ProgressBar value={p.task_count ? (p.completed_task_count * 100) / p.task_count : 0} />
          ) },
          { key: "dates", header: "Timeline", render: (p) => `${formatDate(p.start_date)} – ${formatDate(p.end_date)}` },
        ]}
      />
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPageChange={setPage} />}
      <ProjectFormModal open={createOpen} onClose={() => setCreateOpen(false)}
                        onSaved={(p) => { setCreateOpen(false); router.push(`/projects/${p.id}`); }} />
    </>
  );
}
