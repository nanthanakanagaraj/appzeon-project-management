"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useAuth } from "@/context/AuthContext";
import { FullPageSpinner } from "@/components/Spinner";

/** Protects a page client-side. The backend still enforces every permission. */
export default function AuthGuard({ children, allowedRoles }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const roleAllowed = !allowedRoles || (user && allowedRoles.includes(user.role));

  useEffect(() => {
    if (loading) return;
    if (!user) router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    else if (!roleAllowed) router.replace("/dashboard");
  }, [loading, user, roleAllowed, router, pathname]);

  if (loading || !user || !roleAllowed) return <FullPageSpinner />;
  return children;
}
