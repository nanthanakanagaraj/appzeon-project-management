import { PRIORITY_LABELS, PROJECT_STATUS_LABELS, ROLE_LABELS, STATUS_LABELS } from "@/lib/format";
import styles from "./Badge.module.css";

const STATUS_TONE = { pending: "grey", in_progress: "blue", in_review: "amber", completed: "green" };
const PRIORITY_TONE = { low: "grey", medium: "blue", high: "orange", critical: "red" };
const PROJECT_TONE = { planned: "grey", active: "blue", on_hold: "amber", completed: "green" };
const ROLE_TONE = { admin: "purple", pm: "blue", developer: "green" };

export default function Badge({ tone = "grey", children, dot = false }) {
  return (
    <span className={`${styles.badge} ${styles[tone]}`}>
      {dot && <span className={styles.dot} />}
      {children}
    </span>
  );
}

export const StatusBadge = ({ status }) => (
  <Badge tone={STATUS_TONE[status]} dot>{STATUS_LABELS[status] || status}</Badge>
);
export const PriorityBadge = ({ priority }) => (
  <Badge tone={PRIORITY_TONE[priority]}>{PRIORITY_LABELS[priority] || priority}</Badge>
);
export const ProjectStatusBadge = ({ status }) => (
  <Badge tone={PROJECT_TONE[status]} dot>{PROJECT_STATUS_LABELS[status] || status}</Badge>
);
export const RoleBadge = ({ role }) => <Badge tone={ROLE_TONE[role]}>{ROLE_LABELS[role] || role}</Badge>;
export const OverdueBadge = () => <Badge tone="red">Overdue</Badge>;
