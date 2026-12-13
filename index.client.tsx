import type { PluginClientContext } from "@getpaseo/plugin/client";
import { QuickChoicesCard } from "./client/QuickChoicesCard";
import { SettingsScreen } from "./client/SettingsScreen";
import { resetLocaleStore, setHostLocaleGetter } from "./client/locale-store";
import { quickChoicesDataSchema } from "./shared/choices";

export default function contribute(client: PluginClientContext) {
  setHostLocaleGetter(() => client.i18n?.locale);

  const removeRenderer = client.addTimelineRenderer({
    kind: "quick-choices",
    version: 1,
    schema: quickChoicesDataSchema,
    Component: QuickChoicesCard,
  });

  const removeSettings = client.addSettingsScreen({
    id: "quick-choices-settings",
    title: "Quick Choices",
    icon: "ListChecks",
    Component: SettingsScreen,
  });

  return () => {
    removeRenderer();
    removeSettings();
    resetLocaleStore();
  };
}
