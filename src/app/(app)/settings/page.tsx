import { GoOnTo } from "@/components/layout/first-app-page";
import { SETTINGS_GROUPS } from "@/lib/navigation/apps";

// /settings alone has nothing of its own: it opens the first settings page.
export default function SettingsIndexPage() {
  return <GoOnTo href={SETTINGS_GROUPS[0]?.items[0]?.href ?? "/"} />;
}
