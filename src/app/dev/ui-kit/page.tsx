import { notFound } from "next/navigation";

import { UiKitShowcase } from "@/components/dev/ui-kit-showcase";
import { environmentSettings } from "@/lib/environment/current-environment";

export const metadata = { title: "UI kit" };

// Every UI kit component in every variant, for comparing with the old app
// side by side. In development and preview builds only (the environment
// table's showUiKit): in staging and production this route is not found.
export default function UiKitPage() {
  if (!environmentSettings.showUiKit) notFound();
  return <UiKitShowcase />;
}
