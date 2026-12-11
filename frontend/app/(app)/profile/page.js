"use client";

import { useEffect, useState } from "react";
import { RoleBadge } from "@/components/Badge";
import Button from "@/components/Button";
import ErrorBanner from "@/components/ErrorBanner";
import Input from "@/components/Input";
import PageHeader from "@/components/PageHeader";
import { useAuth } from "@/context/AuthContext";
import api, { getErrorMessage } from "@/lib/api";
import { formatDate } from "@/lib/format";
import styles from "./profile.module.css";

const EMPTY_PW = { current: "", next: "", confirm: "" };

export default function ProfilePage() {
  const { user, setUser } = useAuth();
  const [name, setName] = useState(user.name);
  const [nameError, setNameError] = useState("");
  const [pw, setPw] = useState(EMPTY_PW);
  const [pwErrors, setPwErrors] = useState({});
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  useEffect(() => setName(user.name), [user.name]);

  const saveName = async (e) => {
    e.preventDefault();
    setError(""); setSuccess("");
    if (name.trim().length < 2) return setNameError("Name must be at least 2 characters");
    setBusy("name");
    try {
      const { data } = await api.patch("/auth/me", { name: name.trim() });
      setUser(data);
      setSuccess("Your name was updated.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const savePassword = async (e) => {
    e.preventDefault();
    setError(""); setSuccess("");
    const er = {};
    if (!pw.current) er.current = "Enter your current password";
    if (pw.next.length < 8) er.next = "New password must be at least 8 characters";
    if (pw.confirm !== pw.next) er.confirm = "Passwords do not match";
    setPwErrors(er);
    if (Object.keys(er).length) return;
    setBusy("pw");
    try {
      await api.patch("/auth/me", { current_password: pw.current, new_password: pw.next });
      setPw(EMPTY_PW);
      setSuccess("Your password was changed.");
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const setPwField = (f) => (e) => { setPw({ ...pw, [f]: e.target.value }); setPwErrors({ ...pwErrors, [f]: undefined }); };

  return (
    <>
      <PageHeader title="Profile" subtitle="Your account details and security." />
      <ErrorBanner message={error} onClose={() => setError("")} />
      {success && <div className={styles.success} role="status">{success}</div>}

      <div className="card" style={{ marginBottom: 16 }}>
        <div className={styles.identity}>
          <span className={styles.avatar}>{user.name.split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</span>
          <div>
            <h2>{user.name}</h2>
            <p className="muted">{user.email}</p>
          </div>
        </div>
        <dl className={styles.meta}>
          <div><dt>Role</dt><dd><RoleBadge role={user.role} /></dd></div>
          <div><dt>Status</dt><dd>{user.is_active ? "Active" : "Inactive"}</dd></div>
          <div><dt>Joined</dt><dd>{formatDate(user.created_at)}</dd></div>
        </dl>
      </div>

      <div className="grid-2">
        <form className="card stack" onSubmit={saveName} noValidate>
          <h2 className="card-title" style={{ margin: 0 }}>Edit name</h2>
          <Input label="Full name" value={name} onChange={(e) => { setName(e.target.value); setNameError(""); }} error={nameError} required />
          <Input label="Email" value={user.email} disabled hint="Contact an admin to change your email." />
          <div><Button type="submit" loading={busy === "name"} disabled={name.trim() === user.name}>Save name</Button></div>
        </form>

        <form className="card stack" onSubmit={savePassword} noValidate>
          <h2 className="card-title" style={{ margin: 0 }}>Change password</h2>
          <Input label="Current password" type="password" autoComplete="current-password" value={pw.current} onChange={setPwField("current")} error={pwErrors.current} required />
          <Input label="New password" type="password" autoComplete="new-password" value={pw.next} onChange={setPwField("next")} error={pwErrors.next} hint="At least 8 characters" required />
          <Input label="Confirm new password" type="password" autoComplete="new-password" value={pw.confirm} onChange={setPwField("confirm")} error={pwErrors.confirm} required />
          <div><Button type="submit" loading={busy === "pw"}>Change password</Button></div>
        </form>
      </div>
    </>
  );
}
