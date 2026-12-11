"use client";

import { useCallback, useState } from "react";
import AuthGuard from "@/components/AuthGuard";
import Badge, { RoleBadge } from "@/components/Badge";
import Button from "@/components/Button";
import ConfirmDialog from "@/components/ConfirmDialog";
import DataTable from "@/components/DataTable";
import ErrorBanner from "@/components/ErrorBanner";
import Input from "@/components/Input";
import Modal from "@/components/Modal";
import PageHeader from "@/components/PageHeader";
import Pagination from "@/components/Pagination";
import SearchBar from "@/components/SearchBar";
import Select from "@/components/Select";
import { useAuth } from "@/context/AuthContext";
import api, { getErrorMessage, getFieldErrors } from "@/lib/api";
import { EMAIL_RE, formatDate, ROLE_LABELS, toOptions } from "@/lib/format";
import useAsync from "@/lib/useAsync";

const PAGE_SIZE = 10;
const NEW_USER = { name: "", email: "", password: "", role: "developer" };

function UsersContent() {
  const { user: me } = useAuth();
  const [q, setQ] = useState("");
  const [role, setRole] = useState("");
  const [page, setPage] = useState(1);
  const { data, loading, error, reload } = useAsync(
    () => api.get("/users", { params: { q: q || undefined, role: role || undefined, page, page_size: PAGE_SIZE } }).then((r) => r.data),
    [q, role, page]
  );

  const [createOpen, setCreateOpen] = useState(false);
  const [form, setForm] = useState(NEW_USER);
  const [formErrors, setFormErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [saving, setSaving] = useState(false);

  const [editing, setEditing] = useState(null);
  const [editRole, setEditRole] = useState("developer");
  const [confirm, setConfirm] = useState(null);
  const [actionError, setActionError] = useState("");

  const onSearch = useCallback((v) => { setQ(v); setPage(1); }, []);

  const openCreate = () => { setForm(NEW_USER); setFormErrors({}); setFormError(""); setCreateOpen(true); };

  const createUser = async (e) => {
    e.preventDefault();
    const er = {};
    if (form.name.trim().length < 2) er.name = "Name must be at least 2 characters";
    if (!EMAIL_RE.test(form.email.trim())) er.email = "Enter a valid email address";
    if (form.password.length < 8) er.password = "Password must be at least 8 characters";
    setFormErrors(er);
    if (Object.keys(er).length) return;
    setSaving(true);
    setFormError("");
    try {
      await api.post("/users", { ...form, name: form.name.trim(), email: form.email.trim() });
      setCreateOpen(false);
      setPage(1);
      reload();
    } catch (err) {
      setFormErrors(getFieldErrors(err));
      setFormError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const saveRole = async () => {
    setSaving(true);
    setActionError("");
    try {
      await api.patch(`/users/${editing.id}`, { role: editRole });
      setEditing(null);
      reload();
    } catch (err) {
      setActionError(getErrorMessage(err));
      setEditing(null);
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async () => {
    setSaving(true);
    setActionError("");
    try {
      if (confirm.is_active) await api.delete(`/users/${confirm.id}`);
      else await api.patch(`/users/${confirm.id}`, { is_active: true });
      reload();
    } catch (err) {
      setActionError(getErrorMessage(err));
    } finally {
      setSaving(false);
      setConfirm(null);
    }
  };

  return (
    <>
      <PageHeader title="Users" subtitle="Manage team members, roles and access."
                  actions={<Button onClick={openCreate}>+ New user</Button>} />
      <ErrorBanner message={actionError} onClose={() => setActionError("")} />
      <div className="toolbar">
        <SearchBar onSearch={onSearch} placeholder="Search name or email" />
        <Select label="Role" value={role} onChange={(e) => { setRole(e.target.value); setPage(1); }}
                placeholder="All roles" options={toOptions(ROLE_LABELS)} />
      </div>
      {error && <ErrorBanner message={getErrorMessage(error)} onRetry={reload} />}
      <DataTable
        loading={loading && !data}
        rows={data?.items}
        emptyTitle="No users found"
        emptyMessage="Try a different search or role filter."
        columns={[
          { key: "name", header: "Name", render: (u) => <strong>{u.name}</strong> },
          { key: "email", header: "Email" },
          { key: "role", header: "Role", render: (u) => <RoleBadge role={u.role} /> },
          { key: "is_active", header: "Status", render: (u) => <Badge tone={u.is_active ? "green" : "grey"} dot>{u.is_active ? "Active" : "Inactive"}</Badge> },
          { key: "created_at", header: "Joined", render: (u) => formatDate(u.created_at) },
          { key: "actions", header: "Actions", render: (u) => u.id === me.id ? <span className="muted">You</span> : (
            <div className="row">
              <Button size="sm" variant="secondary" onClick={() => { setEditing(u); setEditRole(u.role); }}>Edit role</Button>
              <Button size="sm" variant={u.is_active ? "ghost" : "secondary"} onClick={() => setConfirm(u)}>
                {u.is_active ? "Deactivate" : "Activate"}
              </Button>
            </div>
          ) },
        ]}
      />
      {data && <Pagination page={data.page} pages={data.pages} total={data.total} pageSize={data.page_size} onPageChange={setPage} />}

      <Modal open={createOpen} onClose={() => setCreateOpen(false)} title="New user"
             footer={<><Button variant="secondary" onClick={() => setCreateOpen(false)} disabled={saving}>Cancel</Button>
                       <Button type="submit" form="user-form" loading={saving}>Create user</Button></>}>
        <ErrorBanner message={formError} />
        <form id="user-form" className="stack" onSubmit={createUser} noValidate>
          <Input label="Full name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} error={formErrors.name} required />
          <Input label="Email" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} error={formErrors.email} required />
          <Input label="Temporary password" type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })}
                 error={formErrors.password} hint="At least 8 characters" required />
          <Select label="Role" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} options={toOptions(ROLE_LABELS)} />
        </form>
      </Modal>

      <Modal open={Boolean(editing)} onClose={() => setEditing(null)} title={`Change role: ${editing?.name || ""}`} size="sm"
             footer={<><Button variant="secondary" onClick={() => setEditing(null)} disabled={saving}>Cancel</Button>
                       <Button onClick={saveRole} loading={saving}>Save role</Button></>}>
        <Select label="Role" value={editRole} onChange={(e) => setEditRole(e.target.value)} options={toOptions(ROLE_LABELS)} />
      </Modal>

      <ConfirmDialog
        open={Boolean(confirm)}
        title={confirm?.is_active ? "Deactivate user?" : "Activate user?"}
        message={confirm?.is_active
          ? `${confirm?.name} will no longer be able to sign in. Their history is kept.`
          : `${confirm?.name} will be able to sign in again.`}
        confirmLabel={confirm?.is_active ? "Deactivate" : "Activate"}
        danger={confirm?.is_active}
        loading={saving}
        onConfirm={toggleActive}
        onCancel={() => setConfirm(null)}
      />
    </>
  );
}

export default function UsersPage() {
  return (
    <AuthGuard allowedRoles={["admin"]}>
      <UsersContent />
    </AuthGuard>
  );
}
