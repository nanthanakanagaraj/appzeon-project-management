"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Button from "@/components/Button";
import ErrorBanner from "@/components/ErrorBanner";
import Input from "@/components/Input";
import { FullPageSpinner } from "@/components/Spinner";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage, getFieldErrors } from "@/lib/api";
import { EMAIL_RE } from "@/lib/format";
import BrandPanel from "../login/BrandPanel";
import styles from "../login/auth.module.css";

export default function RegisterPage() {
  const { register, user, loading } = useAuth();
  const router = useRouter();
  const [form, setForm] = useState({ name: "", email: "", password: "", confirm: "" });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!loading && user) router.replace("/dashboard");
  }, [loading, user, router]);

  const set = (field) => (e) => {
    setForm((f) => ({ ...f, [field]: e.target.value }));
    setErrors((er) => ({ ...er, [field]: undefined }));
  };

  const validate = () => {
    const er = {};
    if (form.name.trim().length < 2) er.name = "Name must be at least 2 characters";
    if (!form.email.trim()) er.email = "Email is required";
    else if (!EMAIL_RE.test(form.email.trim())) er.email = "Enter a valid email address";
    if (form.password.length < 8) er.password = "Password must be at least 8 characters";
    if (!form.confirm) er.confirm = "Please confirm your password";
    else if (form.confirm !== form.password) er.confirm = "Passwords do not match";
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setServerError("");
    if (!validate()) return;
    setSubmitting(true);
    try {
      await register(form.name, form.email, form.password);
      router.replace("/dashboard");
    } catch (err) {
      setErrors(getFieldErrors(err));
      setServerError(getErrorMessage(err, "Registration failed"));
      setSubmitting(false);
    }
  };

  if (loading || user) return <FullPageSpinner />;

  return (
    <div className={styles.page}>
      <BrandPanel />
      <section className={styles.formPanel}>
        <div className={styles.card}>
          <h1 className={styles.title}>Create account</h1>
          <p className={styles.subtitle}>New accounts join as developers. An admin can change your role.</p>
          <ErrorBanner message={serverError} onClose={() => setServerError("")} />
          <form className={styles.form} onSubmit={onSubmit} noValidate>
            <Input label="Full name" autoComplete="name" value={form.name} onChange={set("name")}
                   error={errors.name} required />
            <Input label="Email" type="email" autoComplete="email" value={form.email} onChange={set("email")}
                   error={errors.email} required />
            <Input label="Password" type="password" autoComplete="new-password" value={form.password}
                   onChange={set("password")} error={errors.password} hint="At least 8 characters" required />
            <Input label="Confirm password" type="password" autoComplete="new-password" value={form.confirm}
                   onChange={set("confirm")} error={errors.confirm} required />
            <Button type="submit" block loading={submitting}>Create account</Button>
          </form>
          <p className={styles.switch}>
            Already have an account? <Link href="/login">Sign in</Link>
          </p>
        </div>
      </section>
    </div>
  );
}
