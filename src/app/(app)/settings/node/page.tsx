import type { Metadata } from "next";

import { NodeStatusScreen } from "@/components/node-status/node-status-screen";

export const metadata: Metadata = {
  title: "Node status"
};

export default function NodeStatusPage() {
  return <NodeStatusScreen />;
}
