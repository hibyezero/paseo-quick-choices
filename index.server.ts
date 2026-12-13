import type { PluginServerContext } from "@getpaseo/plugin/server";
import { QuickChoicesService } from "./server/handler";
import { markSelectedRpc } from "./shared/choices";
import { getSettingsRpc, quickChoicesSettings } from "./shared/settings";

export default function contribute(server: PluginServerContext) {
  const settingsHandle = server.registerSettings(quickChoicesSettings);
  const service = new QuickChoicesService();

  void settingsHandle.read().then((current) => {
    if (current.status === "ready") {
      service.updateSettings(current.values);
    } else {
      console.error("[quick-choices] settings invalid, using defaults:", current.error);
    }
  });
  const unsubscribeSettings = settingsHandle.subscribe((next) => {
    if (next.status === "ready") {
      service.updateSettings(next.values);
    }
  });

  const removeTurnHook = server.addHook("agent.turn.after", (payload, context) =>
    service.handleTurnAfter(payload, context),
  );
  const removePermissionHook = server.addHook("agent.permission.before", (payload, context) =>
    service.handlePermissionBefore(payload, context),
  );

  server.handle(markSelectedRpc, (input, context) =>
    service.handleMarkSelected(input, context),
  );
  server.handle(getSettingsRpc, async () => service.getSettings());

  return () => {
    unsubscribeSettings();
    removeTurnHook();
    removePermissionHook();
    service.clear();
  };
}
