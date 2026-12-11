"use client";

import { useEffect, useState } from "react";
import api, { getErrorMessage, getFieldErrors } from "@/lib/api";
import { PROJECT_STATUS_LABELS, toOptions } from "@/lib/format";
import Button from "./Button";
import ErrorBanner from "./ErrorBanner";
import Input from "./Input";
import Modal from "./Modal";
import Select from "./Select";
import Textarea from "./Textarea";

const EMPTY = { name: "", description: "", status: "planned", start_date: "", end_date: "", manager_id: "" };

/** Create/edit a project. limited=true (PM) only allows status + description. */
export default function ProjectFormModal({ open, onClose, onSaved, project, limited = false }) {
  const [form, setForm] = useState(EMPTY);
  const [managers, setManagers] = useState([]);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError("");
    setForm(project ? {
      name: project.name, description: project.description || "", status: project.status,
      start_date: project.start_date, end_date: project.end_date, manager_id: project.manager?.id ? String(project.manager.id) : "",
    } : EMPTY);
    if (!limited) {
      api.get("/users", { params: { role: "pm", is_active: true, page_size: 100 } })
        .then((r) => setManagers(r.data.items))
        .catch(() => setManagers([]));
    }
  }, [open, project, limited]);

  const set = (f) => (e) => {
    setForm((s) => ({ ...s, [f]: e.target.value }));
    setErrors((er) => ({ ...er, [f]: undefined }));
  };

  const validate = () => {
    const er = {};
    if (!limited) {
      if (form.name.trim().length < 3) er.name = "Name must be at least 3 characters";
      if (!form.start_date) er.start_date = "Start date is required";
      if (!form.end_date) er.end_date = "End date is required";
      if (form.start_date && form.end_date && form.end_date < form.start_date) er.end_date = "End date must be on or after the start date";
    }
    setErrors(er);
    return !Object.keys(er).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError("");
    if (!validate()) return;
    setSaving(true);
    try {
      let saved;
      if (limited) {
        saved = (await api.put(`/projects/${project.id}`, { status: form.status, description: form.description })).data;
      } else if (project) {
        saved = (await api.put(`/projects/${project.id}`, {
          name: form.name.trim(), description: form.description, status: form.status,
          start_date: form.start_date, end_date: form.end_date,
        })).data;
        if (form.manager_id && Number(form.manager_id) !== project.manager?.id) {
          saved = (await api.put(`/projects/${project.id}/manager`, { manager_id: Number(form.manager_id) })).data;
        }
      } else {
        saved = (await api.post("/projects", {
          name: form.name.trim(), description: form.description || null, status: form.status,
          start_date: form.start_date, end_date: form.end_date,
          manager_id: form.manager_id ? Number(form.manager_id) : null,
        })).data;
      }
      onSaved(saved);
    } catch (err) {
      setErrors(getFieldErrors(err));
      setServerError(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={project ? "Edit project" : "New project"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="project-form" loading={saving}>{project ? "Save changes" : "Create project"}</Button>
        </>
      }
    >
      <ErrorBanner message={serverError} />
      <form id="project-form" className="stack" onSubmit={submit} noValidate>
        {!limited && <Input label="Name" value={form.name} onChange={set("name")} error={errors.name} required />}
        <Textarea label="Description" value={form.description} onChange={set("description")} rows={3} />
        <Select label="Status" value={form.status} onChange={set("status")} options={toOptions(PROJECT_STATUS_LABELS)} />
        {!limited && (
          <>
            <div className="grid-2">
              <Input label="Start date" type="date" value={form.start_date} onChange={set("start_date")} error={errors.start_date} required />
              <Input label="End date" type="date" value={form.end_date} onChange={set("end_date")} error={errors.end_date} required />
            </div>
            <Select label="Project manager" value={form.manager_id} onChange={set("manager_id")} placeholder="— No manager —"
                    options={managers.map((m) => ({ value: String(m.id), label: `${m.name} (${m.email})` }))} />
          </>
        )}
      </form>
    </Modal>
  );
}
