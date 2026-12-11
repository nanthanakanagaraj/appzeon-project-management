"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Button from "@/components/Button";
import ErrorBanner from "@/components/ErrorBanner";
import Input from "@/components/Input";
import { FullPageSpinner } from "@/components/Spinner";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/lib/api";
import { EMAIL_RE } from "@/lib/format";
import BrandPanel from "./BrandPanel";
import styles from "./auth.module.css";

const DEMO = [
  { label: "Admin", email: "admin@appzeon.com", password: "Admin@123" },
  { label: "PM", email: "pm1@appzeon.com", password: "Pm@12345" },
  { label: "Developer", email: "dev1@appzeon.com", password: "Dev@12345" },
];

function safeNext() {
  const next = new URLSearchParams(window.location.search).get("next");
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/dashboard";
}

export default function LoginPage() {
  const { login, user, loading } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ email: "", password: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [notice, setNotice] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [loading, user, router]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("expired")) {
      setNotice("Your session has expired. Please sign in again.");
    }
  }, []);

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const validate = () => {
    const er = {};
    if (!form.email.trim()) er.email = "Email is required";
    else if (!EMAIL_RE.test(form.email.trim())) er.email = "Enter a valid email address";
    if (!form.password) er.password = "Password is required";
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setServerError("");
    if (!validate()) return;
    setSubmitting(true);
    try {
      await login(form.email, form.password);
      router.replace(safeNext());
    } catch (err) {
      setServerError(getErrorMessage(err, "Login failed"));
      setSubmitting(false);
    }
  };

  if (loading || user) return <FullPageSpinner />;

  return (
    <div className={styles.page}>
      <BrandPanel />
      <section className={styles.formPanel}>
        <div className={styles.card}>
          <h1 className={styles.title}>Sign in</h1>
          <p className={styles.subtitle}>Welcome back. Enter your details to continue.</p>
          {notice && <div className={styles.notice}>{notice}</div>}
          <ErrorBanner message={serverError} onClose={() => setServerError("")} />
          <form className={styles.form} onSubmit={onSubmit} noValidate>
            <Input label="Email" type="email" autoComplete="email" value={form.email}
                   onChange={set("email")} error={errors.email} required />
            <Input label="Password" type="password" autoComplete="current-password" value={form.password}
                   onChange={set("password")} error={errors.password} required />
            <Button type="submit" block loading={submitting}>Sign in</Button>
          </form>
          <p className={styles.switch}>
            New here? <Link href="/register">Create an account</Link>
          </p>
          <div className={styles.demo}>
            <p className={styles.demoTitle}>Demo accounts</p>
            <div className={styles.demoList}>
              {DEMO.map((d) => (
                <button key={d.label} type="button" className={styles.demoBtn}
                        onClick={() => { setForm({ email: d.email, password: d.password }); setErrors({}); }}>
                  {d.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
