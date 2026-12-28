import type { Metadata } from "next";
import { AdminPanel } from "@/components/admin/AdminPanel";

// The page itself holds no data: everything comes from /api/admin after signing in.
export const metadata: Metadata = {
  title: { absolute: "Admin · Fusion Office" },
  robots: { index: false, follow: false },
};

export default function AdminPage() {
  return <AdminPanel />;
}
