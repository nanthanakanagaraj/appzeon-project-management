import styles from "./ErrorBanner.module.css";

export default function ErrorBanner({ message, onRetry, onClose }) {
  if (!message) return null;
  return (
    <div className={styles.banner} role="alert">
      <span className={styles.text}>{message}</span>
      <span className={styles.actions}>
        {onRetry && (
          <button type="button" className={styles.link} onClick={onRetry}>Retry</button>
        )}
        {onClose && (
          <button type="button" className={styles.link} onClick={onClose} aria-label="Dismiss">✕</button>
        )}
      </span>
    </div>
  );
}
