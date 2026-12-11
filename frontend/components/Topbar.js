"use client";

import { useAuth } from "@/context/AuthContext";
import { RoleBadge } from "./Badge";
import { LogoutIcon, MenuIcon } from "./icons";
import styles from "./Topbar.module.css";

export default function Topbar({ onMenu }) {
  const { user, logout } = useAuth();
  const initials = (user?.name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

  return (
    <header className={styles.topbar}>
      <button type="button" className={styles.menu} onClick={onMenu} aria-label="Open menu">
        <MenuIcon />
      </button>
      <div className={styles.spacer} />
      <div className={styles.user}>
        <span className={styles.avatar} aria-hidden="true">{initials}</span>
        <span className={styles.meta}>
          <span className={styles.name}>{user?.name}</span>
          <RoleBadge role={user?.role} />
        </span>
      </div>
      <button type="button" className={styles.logout} onClick={logout}>
        <LogoutIcon />
        <span className={styles.logoutText}>Logout</span>
      </button>
    </header>
  );
}
