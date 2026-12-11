"use client";

import { useEffect, useRef, useState } from "react";
import styles from "./SearchBar.module.css";

/** Calls onSearch 300ms after the user stops typing. */
export default function SearchBar({ value = "", onSearch, placeholder = "Search...", label = "Search", delay = 300 }) {
  const [term, setTerm] = useState(value);
  const lastSent = useRef(value);

  useEffect(() => {
    if (term === lastSent.current) return undefined;
    const t = setTimeout(() => {
      lastSent.current = term;
      onSearch(term.trim());
    }, delay);
    return () => clearTimeout(t);
  }, [term, delay, onSearch]);

  return (
    <div className={styles.field}>
      <label className={styles.label}>
        {label}
        <span className={styles.box}>
          <svg className={styles.icon} width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            type="search"
            className={styles.input}
            value={term}
            placeholder={placeholder}
            onChange={(e) => setTerm(e.target.value)}
          />
        </span>
      </label>
    </div>
  );
}
