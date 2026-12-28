import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPanel } from "@/components/admin/AdminPanel";
import { isAdminPath } from "@/lib/adminPath";

// The admin panel, at its secret path only. Every other unknown one-part address is a normal 404.
export const dynamic = "force-dynamic";

type Props = { params: Promise<{ admin: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  if (!isAdminPath(`/${(await params).admin}`)) notFound();
  return { title: { absolute: "Admin · Fusion Office" }, robots: { index: false, follow: false } };
}

export default async function AdminPage({ params }: Props) {
  if (!isAdminPath(`/${(await params).admin}`)) notFound();
  return <AdminPanel />;
}
