import styles from "./Pagination.module.css";

function pageWindow(page, pages) {
  const set = new Set([1, pages, page - 1, page, page + 1]);
  const list = [...set].filter((p) => p >= 1 && p <= pages).sort((a, b) => a - b);
  const out = [];
  list.forEach((p, i) => {
    if (i > 0 && p - list[i - 1] > 1) out.push("gap-" + p);
    out.push(p);
  });
  return out;
}

export default function Pagination({ page, pages, total, pageSize, onPageChange }) {
  if (!total) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(page * pageSize, total);
  return (
    <nav className={styles.bar} aria-label="Pagination">
      <span className={styles.summary}>
        Showing <strong>{from}</strong>–<strong>{to}</strong> of <strong>{total}</strong>
      </span>
      {pages > 1 && (
        <div className={styles.pages}>
          <button type="button" className={styles.btn} disabled={page <= 1} onClick={() => onPageChange(page - 1)}>
            ‹ Prev
          </button>
          {pageWindow(page, pages).map((p) =>
            typeof p === "string" ? (
              <span key={p} className={styles.gap}>…</span>
            ) : (
              <button
                type="button"
                key={p}
                className={`${styles.btn} ${p === page ? styles.active : ""}`}
                aria-current={p === page ? "page" : undefined}
                onClick={() => onPageChange(p)}
              >
                {p}
              </button>
            )
          )}
          <button type="button" className={styles.btn} disabled={page >= pages} onClick={() => onPageChange(page + 1)}>
            Next ›
          </button>
        </div>
      )}
    </nav>
  );
}
