import styles from "./StatCard.module.css";

export default function StatCard({ label, value, hint, tone = "primary" }) {
  return (
    <div className={`${styles.card} ${styles[tone]}`}>
      <span className={styles.label}>{label}</span>
      <span className={styles.value}>{value}</span>
      {hint && <span className={styles.hint}>{hint}</span>}
    </div>
  );
}
