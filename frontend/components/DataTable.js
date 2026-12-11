import EmptyState from "./EmptyState";
import { SectionSpinner } from "./Spinner";
import styles from "./DataTable.module.css";

/**
 * columns: [{ key, header, render?: (row) => node, width?, align? }]
 */
export default function DataTable({
  columns,
  rows,
  rowKey = "id",
  onRowClick,
  loading = false,
  emptyTitle = "Nothing here yet",
  emptyMessage,
  emptyAction,
}) {
  if (loading) return <SectionSpinner />;
  if (!rows || rows.length === 0) {
    return <EmptyState title={emptyTitle} message={emptyMessage} action={emptyAction} />;
  }
  return (
    <div className={styles.wrapper}>
      <table className={styles.table}>
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} style={{ width: c.width, textAlign: c.align || "left" }}>{c.header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row[rowKey]}
              className={onRowClick ? styles.clickable : ""}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              tabIndex={onRowClick ? 0 : undefined}
              onKeyDown={onRowClick ? (e) => e.key === "Enter" && onRowClick(row) : undefined}
            >
              {columns.map((c) => (
                <td key={c.key} data-label={c.header} style={{ textAlign: c.align || "left" }}>
                  {c.render ? c.render(row) : row[c.key] ?? "—"}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
