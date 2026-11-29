import { redirect } from "next/navigation";
import { verifyAdminSession } from "@/lib/admin/auth";
import { AdminLayoutClient } from "./AdminLayoutClient";

export const metadata = {
  title: "Admin Portal | Tea N Beauty",
  robots: {
    index: false,
    follow: false,
  },
};

export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const auth = await verifyAdminSession();

  if (!auth.ok) {
    if (auth.status === 401) {
      redirect("/login?redirect=/admin");
    }
    // Non-admin logged-in users are redirected to the home page
    redirect("/");
  }

  return (
    <AdminLayoutClient adminEmail={auth.adminEmail}>
      {children}
    </AdminLayoutClient>
  );
}
