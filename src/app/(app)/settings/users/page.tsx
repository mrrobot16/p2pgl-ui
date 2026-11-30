import type { Metadata } from "next";

import { ManageUsersScreen } from "@/components/people/manage-users-screen";

export const metadata: Metadata = {
  title: "Manage users"
};

export default function ManageUsersPage() {
  return <ManageUsersScreen />;
}
