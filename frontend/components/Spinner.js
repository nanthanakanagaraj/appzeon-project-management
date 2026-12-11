import styles from "./Spinner.module.css";

export default function Spinner({ size = "md", label = "Loading..." }) {
  return (
    <span className={styles.wrap} role="status" aria-live="polite">
      <span className={`${styles.spinner} ${styles[size]}`} />
      <span className="visually-hidden">{label}</span>
    </span>
  );
}

export function FullPageSpinner() {
  return (
    <div className={styles.full}>
      <Spinner size="lg" />
    </div>
  );
}

export function SectionSpinner({ label = "Loading..." }) {
  return (
    <div className={styles.section}>
      <Spinner />
      <span className="muted">{label}</span>
    </div>
  );
}
