import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import {
  SettingsAction,
  SettingsCard,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
} from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo } from "react";
import { Text, View } from "react-native";
import { t } from "../shared/i18n";
import {
  quickChoicesSettings,
  type LanguageSetting,
  type QuickChoicesSettings,
} from "../shared/settings";
import { setLanguageSetting, useLocale } from "./locale-store";

export function SettingsScreen({ theme }: PluginSurfaceProps) {
  const settings = useSettings(quickChoicesSettings);
  const locale = useLocale();
  const muted = useMemo(() => ({ color: theme.colors.foregroundMuted, fontSize: 13 }), [theme]);

  const savedLanguage = settings.status === "ready" ? settings.values.language : null;
  useEffect(() => {
    if (savedLanguage) {
      setLanguageSetting(savedLanguage);
    }
  }, [savedLanguage]);

  if (settings.status === "loading") {
    return <Text style={muted}>{t(locale, "common.loading")}</Text>;
  }
  if (settings.status !== "ready") {
    return (
      <SettingsSection title={t(locale, "brand.name")}>
        <SettingsCard>
          <SettingsAction
            label={t(locale, "settings.unreadable")}
            hint={settings.error}
            actionLabel={t(locale, "settings.reset")}
            onPress={() => void settings.reset()}
          />
        </SettingsCard>
      </SettingsSection>
    );
  }

  const values = settings.values;
  const save = (patch: Partial<QuickChoicesSettings>) => {
    void settings.save({ ...values, ...patch }, settings.revision);
  };

  return (
    <View style={{ gap: 16 }}>
      <SettingsSection title={t(locale, "settings.generalTitle")}>
        <SettingsCard>
          <SettingsSelect
            label={t(locale, "settings.languageLabel")}
            hint={t(locale, "settings.languageHint")}
            value={values.language}
            options={[
              { value: "auto", label: t(locale, "settings.languageAuto") },
              { value: "en", label: t(locale, "settings.languageEn") },
              { value: "zh-CN", label: t(locale, "settings.languageZh") },
            ]}
            onValueChange={(next) => {
              const lang = next as LanguageSetting;
              setLanguageSetting(lang);
              save({ language: lang });
            }}
          />
          <SettingsSwitch
            label={t(locale, "settings.enabledLabel")}
            hint={t(locale, "settings.enabledHint")}
            value={values.enabled}
            onValueChange={(enabled) => save({ enabled })}
          />
          <SettingsSwitch
            label={t(locale, "settings.customInputLabel")}
            hint={t(locale, "settings.customInputHint")}
            value={values.showCustomInput}
            onValueChange={(showCustomInput) => save({ showCustomInput })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t(locale, "settings.guardTitle")}>
        <SettingsCard>
          <SettingsSwitch
            label={t(locale, "settings.interceptLabel")}
            hint={t(locale, "settings.interceptHint")}
            value={values.interceptAskQuestion}
            onValueChange={(interceptAskQuestion) => save({ interceptAskQuestion })}
          />
        </SettingsCard>
      </SettingsSection>
    </View>
  );
}
