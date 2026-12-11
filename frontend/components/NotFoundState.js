import Link from "next/link";
import Button from "./Button";
import EmptyState from "./EmptyState";

export default function NotFoundState({ what = "page", backHref = "/dashboard", backLabel = "Back to dashboard" }) {
  return (
    <EmptyState
      title="Not found or no access"
      message={`This ${what} does not exist, or you do not have permission to view it.`}
      action={<Link href={backHref}><Button variant="secondary">{backLabel}</Button></Link>}
    />
  );
}
