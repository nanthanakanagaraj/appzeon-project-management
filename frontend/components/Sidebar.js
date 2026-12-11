"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { CloseIcon, DashboardIcon, ProfileIcon, ProjectIcon, TaskIcon, UsersIcon } from "./icons";
import styles from "./Sidebar.module.css";

const ALL = ["admin", "pm", "developer"];
export const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: DashboardIcon, roles: ALL },
  { href: "/projects", label: "Projects", icon: ProjectIcon, roles: ALL },
  { href: "/tasks", label: "Tasks", icon: TaskIcon, roles: ALL },
  { href: "/users", label: "Users", icon: UsersIcon, roles: ["admin"] },
  { href: "/profile", label: "Profile", icon: ProfileIcon, roles: ALL },
];

export default function Sidebar({ open, onClose }) {
  const { user } = useAuth();
  const pathname = usePathname();
  const items = NAV_ITEMS.filter((i) => user && i.roles.includes(user.role));

  return (
    <aside className={`${styles.sidebar} ${open ? styles.open : ""}`} aria-label="Main navigation">
      <div className={styles.brand}>
        <span className={styles.logo}>A</span>
        <span className={styles.brandText}>APPZEON <strong>PM</strong></span>
        <button type="button" className={styles.close} onClick={onClose} aria-label="Close menu">
          <CloseIcon />
        </button>
      </div>
      <nav className={styles.nav}>
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} className={`${styles.link} ${active ? styles.active : ""}`}
                  aria-current={active ? "page" : undefined}>
              <Icon />
              <span>{label}</span>
            </Link>
          );
        })}
      </nav>
      <div className={styles.footer}>Signed in as<br /><strong>{user?.email}</strong></div>
    </aside>
  );
}
