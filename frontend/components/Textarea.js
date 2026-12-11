import { useId } from "react";
import styles from "./Textarea.module.css";

export default function Textarea({ label, error, hint, required, id, className = "", ...rest }) {
  const autoId = useId();
  const areaId = id || autoId;
  return (
    <div className={`${styles.field} ${className}`}>
      {label && (
        <label htmlFor={areaId} className={styles.label}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}
      <textarea
        id={areaId}
        className={`${styles.control} ${styles.textarea} ${error ? styles.invalid : ""}`}
        aria-invalid={Boolean(error)}
        {...rest}
      />
      {error ? <span className={styles.error}>{error}</span> : hint && <span className={styles.hint}>{hint}</span>}
    </div>
  );
}
