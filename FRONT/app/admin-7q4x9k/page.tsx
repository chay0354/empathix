import type { Metadata } from "next";
import { LangProvider } from "@/components/LangProvider";
import { AdminPanel } from "@/components/AdminPanel";

/** Admin screen: reachable only through this dedicated link (not linked anywhere in the site). */
export const metadata: Metadata = { title: "Empathix · Admin", robots: { index: false, follow: false } };

export default function AdminPage() {
  return (
    <LangProvider>
      <AdminPanel />
    </LangProvider>
  );
}
