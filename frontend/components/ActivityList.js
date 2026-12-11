import Link from "next/link";
import { formatDateTime, STATUS_LABELS } from "@/lib/format";
import EmptyState from "./EmptyState";
import styles from "./ActivityList.module.css";

const label = (v) => STATUS_LABELS[v] || v || "—";

function describe(a) {
  switch (a.action) {
    case "created":
      return <>created the task</>;
    case "status_changed":
      return <>changed status <b>{label(a.old_value)}</b> → <b>{label(a.new_value)}</b></>;
    case "assigned":
      return <>reassigned <b>{a.old_value || "Unassigned"}</b> → <b>{a.new_value || "Unassigned"}</b></>;
    case "updated":
      return <>updated <b>{a.new_value}</b></>;
    case "commented":
      return <>commented: <span className={styles.quote}>“{a.new_value}”</span></>;
    default:
      return a.action;
  }
}

export default function ActivityList({ items = [], showTask = false }) {
  if (!items.length) return <EmptyState title="No activity yet" />;
  return (
    <ol className={styles.list}>
      {items.map((a) => (
        <li key={a.id} className={`${styles.item} ${styles[a.action] || ""}`}>
          <span className={styles.dot} aria-hidden="true" />
          <div className={styles.body}>
            <p>
              <strong>{a.user?.name || "Someone"}</strong> {describe(a)}
              {showTask && a.task && (
                <> on <Link href={`/tasks/${a.task.id}`}>{a.task.title}</Link></>
              )}
            </p>
            <time className={styles.time} dateTime={a.created_at}>{formatDateTime(a.created_at)}</time>
          </div>
        </li>
      ))}
    </ol>
  );
}
