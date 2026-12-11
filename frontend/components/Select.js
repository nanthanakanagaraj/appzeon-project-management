import { useId } from "react";
import styles from "./Select.module.css";

export default function Select({ label, error, options = [], placeholder, required, id, className = "", ...rest }) {
  const autoId = useId();
  const selectId = id || autoId;
  return (
    <div className={`${styles.field} ${className}`}>
      {label && (
        <label htmlFor={selectId} className={styles.label}>
          {label}
          {required && <span className={styles.required}>*</span>}
        </label>
      )}
      <select
        id={selectId}
        className={`${styles.control} ${error ? styles.invalid : ""}`}
        aria-invalid={Boolean(error)}
        {...rest}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
      {error && <span className={styles.error}>{error}</span>}
    </div>
  );
}
