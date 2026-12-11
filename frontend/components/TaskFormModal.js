"use client";

import { useEffect, useState } from "react";
import api, { getErrorMessage, getFieldErrors } from "@/lib/api";
import { PRIORITY_LABELS, toOptions } from "@/lib/format";
import Button from "./Button";
import ErrorBanner from "./ErrorBanner";
import Input from "./Input";
import Modal from "./Modal";
import Select from "./Select";
import Textarea from "./Textarea";

const EMPTY = { project_id: "", title: "", description: "", assignee_id: "", priority: "medium", start_date: "", due_date: "" };

/** Create a task (optionally fixed to a project) or edit an existing one (incl. reassignment). */
export default function TaskFormModal({ open, onClose, onSaved, task, projectId }) {
  const [form, setForm] = useState(EMPTY);
  const [projects, setProjects] = useState([]);
  const [developers, setDevelopers] = useState([]);
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [saving, setSaving] = useState(false);
  const fixedProject = Boolean(task || projectId);

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setServerError("");
    setForm(task ? {
      project_id: String(task.project_id), title: task.title, description: task.description || "",
      assignee_id: task.assignee ? String(task.assignee.id) : "", priority: task.priority,
      start_date: task.start_date || "", due_date: task.due_date,
    } : { ...EMPTY, project_id: projectId ? String(projectId) : "" });
    if (!task && !projectId) {
      api.get("/projects", { params: { page_size: 100 } })
        .then((r) => setProjects(r.data.items))
        .catch(() => setProjects([]));
    }
  }, [open, task, projectId]);

  // Assignee options = active developers who are members of the selected project.
  useEffect(() => {
    if (!open || !form.project_id) {
      setDevelopers([]);
      return;
    }
    api.get("/users/developers", { params: { project_id: form.project_id } })
      .then((r) => setDevelopers(r.data))
      .catch(() => setDevelopers([]));
  }, [open, form.project_id]);

  const set = (f) => (e) => {
    const value = e.target.value;
    setForm((s) => ({ ...s, [f]: value, ...(f === "project_id" ? { assignee_id: "" } : {}) }));
    setErrors((er) => ({ ...er, [f]: undefined }));
  };

  const validate = () => {
    const er = {};
    if (!form.project_id) er.project_id = "Choose a project";
    if (form.title.trim().length < 3) er.title = "Title must be at least 3 characters";
    if (!form.due_date) er.due_date = "Due date is required";
    if (form.start_date && form.due_date && form.due_date < form.start_date) er.due_date = "Due date must be on or after the start date";
    setErrors(er);
    return !Object.keys(er).length;
  };

  const submit = async (e) => {
    e.preventDefault();
    setServerError("");
    if (!validate()) return;
    setSaving(true);
    const body = {
      title: form.title.trim(), description: form.description || null, priority: form.priority,
      start_date: form.start_date || null, due_date: form.due_date,
      assignee_id: form.assignee_id ? Number(form.assignee_id) : null,
    };
    try {
      const { data } = task
        ? await api.put(`/tasks/${task.id}`, body)
        : await api.post("/tasks", { ...body, project_id: Number(form.project_id) });
      onSaved(data);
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
      title={task ? "Edit task" : "New task"}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="task-form" loading={saving}>{task ? "Save changes" : "Create task"}</Button>
        </>
      }
    >
      <ErrorBanner message={serverError} />
      <form id="task-form" className="stack" onSubmit={submit} noValidate>
        {!fixedProject && (
          <Select label="Project" value={form.project_id} onChange={set("project_id")} error={errors.project_id}
                  placeholder="— Select a project —" required
                  options={projects.map((p) => ({ value: String(p.id), label: p.name }))} />
        )}
        <Input label="Title" value={form.title} onChange={set("title")} error={errors.title} required />
        <Textarea label="Description" value={form.description} onChange={set("description")} rows={3} />
        <div className="grid-2">
          <Select label="Assignee" value={form.assignee_id} onChange={set("assignee_id")} placeholder="— Unassigned —"
                  options={developers.map((d) => ({ value: String(d.id), label: d.name }))}
                  error={errors.assignee_id} />
          <Select label="Priority" value={form.priority} onChange={set("priority")} options={toOptions(PRIORITY_LABELS)} />
        </div>
        {form.project_id && developers.length === 0 && (
          <p className="muted" style={{ fontSize: 12 }}>This project has no developer members yet. Add members on the project page.</p>
        )}
        <div className="grid-2">
          <Input label="Start date" type="date" value={form.start_date} onChange={set("start_date")} />
          <Input label="Due date" type="date" value={form.due_date} onChange={set("due_date")} error={errors.due_date} required />
        </div>
      </form>
    </Modal>
  );
}
