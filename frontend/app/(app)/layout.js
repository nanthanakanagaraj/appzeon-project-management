"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import AuthGuard from "@/components/AuthGuard";
import Sidebar from "@/components/Sidebar";
import Topbar from "@/components/Topbar";
import styles from "./layout.module.css";

export default function AppLayout({ children }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const pathname = usePathname();

  useEffect(() => setMenuOpen(false), [pathname]);

  return (
    <AuthGuard>
      <div className={styles.shell}>
        <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
        {menuOpen && <div className={styles.backdrop} onClick={() => setMenuOpen(false)} aria-hidden="true" />}
        <div className={styles.main}>
          <Topbar onMenu={() => setMenuOpen(true)} />
          <main className={styles.content}>{children}</main>
        </div>
      </div>
    </AuthGuard>
  );
}
