import Spinner from "./Spinner";
import styles from "./Button.module.css";

export default function Button({
  children,
  variant = "primary",
  size = "md",
  loading = false,
  disabled = false,
  block = false,
  type = "button",
  className = "",
  ...rest
}) {
  const classes = [styles.btn, styles[variant], styles[size], block ? styles.block : "", className].join(" ");
  return (
    <button type={type} className={classes} disabled={disabled || loading} aria-busy={loading} {...rest}>
      {loading && <Spinner size="sm" />}
      <span>{children}</span>
    </button>
  );
}
