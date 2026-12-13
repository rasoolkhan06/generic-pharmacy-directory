import Link from "next/link";
import { getViewer } from "@/lib/supabase/server";

/** Reads the session cookie, so the layout renders it inside <Suspense>. */
export async function UserMenu() {
  const viewer = await getViewer();
  if (!viewer) {
    return (
      <Link href="/login" className="rounded-lg px-3 py-2 font-medium hover:bg-paper-2">
        Sign in
      </Link>
    );
  }
  return (
    <span className="flex items-center gap-1">
      {viewer.isAdmin && (
        <Link href="/admin" className="rounded-lg bg-highlight px-3 py-2 font-medium">
          Admin
        </Link>
      )}
      <Link href="/account" className="rounded-lg px-3 py-2 font-medium hover:bg-paper-2">
        Account
      </Link>
    </span>
  );
}
