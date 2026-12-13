import type { PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { usePaseo, useRpc, useSettings } from "@getpaseo/plugin/client";
import { useEffect, useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { markSelectedRpc, type ChoiceOption, type QuickChoicesData } from "../shared/choices";
import { t } from "../shared/i18n";
import { quickChoicesSettings } from "../shared/settings";
import { setLanguageSetting, useLocale } from "./locale-store";

export function QuickChoicesCard({
  agentId,
  item,
  theme,
  layout,
}: PluginTimelineItemProps<QuickChoicesData>) {
  const paseo = usePaseo();
  const markSelected = useRpc(markSelectedRpc);
  const settings = useSettings(quickChoicesSettings);
  const locale = useLocale();

  const savedLanguage = settings.status === "ready" ? settings.values.language : null;
  useEffect(() => {
    if (savedLanguage) {
      setLanguageSetting(savedLanguage);
    }
  }, [savedLanguage]);

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [localSelectedId, setLocalSelectedId] = useState<string | null>(null);
  const [localSelectedText, setLocalSelectedText] = useState<string | null>(null);
  const [customText, setCustomText] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const selectedId = localSelectedId ?? item.data.selectedId;
  const customReplyText = localSelectedText ?? item.data.selectedText ?? null;
  const showCustomInput = item.data.showCustomInput ?? true;
  const selectedOption = item.data.options.find((opt) => opt.id === selectedId) ?? null;
  const isLocked = Boolean(pendingId || selectedId);
  const canSendCustom = !isLocked && customText.trim().length > 0;

  const styles = useMemo(
    () => ({
      container: {
        marginTop: 6,
        marginBottom: 4,
        padding: layout.compact ? 10 : 12,
        borderRadius: 12,
        backgroundColor: theme.colors.surface1,
        borderWidth: 1,
        borderColor: theme.colors.border,
        gap: 8,
      },
      headerRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        justifyContent: "space-between" as const,
        gap: 8,
      },
      headerText: {
        fontSize: 12,
        fontWeight: "600" as const,
        color: selectedId ? theme.colors.statusSuccess : theme.colors.foregroundMuted,
      },
      list: {
        gap: 6,
      },
      optionCard: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 10,
        paddingVertical: layout.compact ? 9 : 10,
        paddingHorizontal: 11,
        borderRadius: 9,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface2,
      },
      optionRecommended: {
        borderColor: theme.colors.accent,
      },
      optionSelected: {
        borderColor: theme.colors.statusSuccess,
      },
      optionDimmed: {
        opacity: 0.55,
      },
      badge: {
        minWidth: 24,
        height: 24,
        paddingHorizontal: 6,
        borderRadius: 6,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        backgroundColor: theme.colors.surface1,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      badgeAccent: {
        backgroundColor: theme.colors.accent,
        borderColor: theme.colors.accent,
      },
      badgeSelected: {
        backgroundColor: theme.colors.statusSuccess,
        borderColor: theme.colors.statusSuccess,
      },
      badgeText: {
        fontSize: 12,
        fontWeight: "700" as const,
        color: theme.colors.foreground,
      },
      badgeTextOnFill: {
        color: theme.colors.accentForeground,
      },
      contentCol: {
        flex: 1,
        gap: 2,
      },
      titleRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        flexWrap: "wrap" as const,
        gap: 6,
      },
      titleText: {
        fontSize: 13.5,
        fontWeight: "600" as const,
        color: theme.colors.foreground,
      },
      recPill: {
        paddingHorizontal: 6,
        paddingVertical: 1,
        borderRadius: 4,
        backgroundColor: theme.colors.accent,
      },
      recPillText: {
        fontSize: 10.5,
        fontWeight: "600" as const,
        color: theme.colors.accentForeground,
      },
      detailText: {
        fontSize: 12,
        lineHeight: 17,
        color: theme.colors.foregroundMuted,
      },
      inputRow: {
        flexDirection: "row" as const,
        alignItems: "center" as const,
        gap: 8,
        marginTop: 2,
      },
      textInput: {
        flex: 1,
        minWidth: 0,
        borderRadius: 8,
        borderWidth: 1,
        borderColor: theme.colors.border,
        backgroundColor: theme.colors.surface0,
        color: theme.colors.foreground,
        paddingHorizontal: 10,
        paddingVertical: layout.compact ? 7 : 8,
        fontSize: 13,
      },
      sendBtn: {
        paddingHorizontal: 14,
        paddingVertical: layout.compact ? 8 : 9,
        borderRadius: 8,
        alignItems: "center" as const,
        justifyContent: "center" as const,
        backgroundColor: theme.colors.accent,
      },
      sendBtnDisabled: {
        backgroundColor: theme.colors.surface2,
        borderWidth: 1,
        borderColor: theme.colors.border,
      },
      sendBtnText: {
        fontSize: 13,
        fontWeight: "600" as const,
        color: theme.colors.accentForeground,
      },
      sendBtnTextDisabled: {
        color: theme.colors.foregroundMuted,
      },
      errorText: {
        fontSize: 12,
        color: theme.colors.statusDanger,
      },
    }),
    [theme, layout.compact, selectedId],
  );

  async function handlePress(option: ChoiceOption) {
    if (isLocked) return;

    setPendingId(option.id);
    setErrorMsg(null);
    try {
      await paseo.agents.ref(agentId).send(option.reply);
      setLocalSelectedId(option.id);
      markSelected({
        agentId,
        rowId: item.data.rowId,
        selectedId: option.id,
        selectedText: null,
        options: item.data.options,
        showCustomInput,
      }).catch(() => {});
    } catch (error) {
      const msg = error instanceof Error ? error.message : t(locale, "card.sendFailedFallback");
      setErrorMsg(t(locale, "card.sendFailed", { error: msg }));
    } finally {
      setPendingId(null);
    }
  }

  async function handleCustomSubmit() {
    const trimmed = customText.trim();
    if (isLocked || !trimmed) return;

    setPendingId("__custom__");
    setErrorMsg(null);
    try {
      await paseo.agents.ref(agentId).send(trimmed);
      setLocalSelectedId("__custom__");
      setLocalSelectedText(trimmed);
      setCustomText("");
      markSelected({
        agentId,
        rowId: item.data.rowId,
        selectedId: "__custom__",
        selectedText: trimmed,
        options: item.data.options,
        showCustomInput,
      }).catch(() => {});
    } catch (error) {
      const msg = error instanceof Error ? error.message : t(locale, "card.sendFailedFallback");
      setErrorMsg(t(locale, "card.sendFailed", { error: msg }));
    } finally {
      setPendingId(null);
    }
  }

  const headerLabel = selectedOption
    ? t(locale, "card.headerSelected", { id: selectedOption.id, label: selectedOption.label })
    : selectedId === "__custom__"
      ? t(locale, "card.headerCustomSelected", { text: customReplyText ?? "" })
      : pendingId === "__custom__"
        ? t(locale, "card.headerCustomPending")
        : pendingId
          ? t(locale, "card.headerPending", { id: pendingId })
          : showCustomInput
            ? t(locale, "card.headerIdle")
            : t(locale, "card.headerIdleNoInput");

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.headerText}>{headerLabel}</Text>
      </View>

      <View style={styles.list}>
        {item.data.options.map((opt) => {
          const isSelected = selectedId === opt.id;
          const isPending = pendingId === opt.id;
          const isDimmed = Boolean((selectedId && !isSelected) || (pendingId && !isPending));

          return (
            <Pressable
              key={opt.id}
              accessibilityRole="button"
              accessibilityLabel={t(locale, "card.optionAria", { id: opt.id, label: opt.label })}
              disabled={isLocked}
              onPress={() => void handlePress(opt)}
              style={[
                styles.optionCard,
                opt.recommended && !selectedId ? styles.optionRecommended : null,
                isSelected ? styles.optionSelected : null,
                isDimmed ? styles.optionDimmed : null,
              ]}
            >
              <View
                style={[
                  styles.badge,
                  isSelected
                    ? styles.badgeSelected
                    : opt.recommended
                      ? styles.badgeAccent
                      : null,
                ]}
              >
                <Text
                  style={[
                    styles.badgeText,
                    isSelected || opt.recommended ? styles.badgeTextOnFill : null,
                  ]}
                >
                  {isSelected ? "✓" : opt.id}
                </Text>
              </View>

              <View style={styles.contentCol}>
                <View style={styles.titleRow}>
                  <Text style={styles.titleText}>{opt.label}</Text>
                  {opt.recommended ? (
                    <View style={styles.recPill}>
                      <Text style={styles.recPillText}>{t(locale, "card.recommended")}</Text>
                    </View>
                  ) : null}
                </View>
                {opt.detail ? <Text style={styles.detailText}>{opt.detail}</Text> : null}
              </View>
            </Pressable>
          );
        })}
      </View>

      {showCustomInput ? (
        <View style={styles.inputRow}>
          <TextInput
            value={customText}
            onChangeText={setCustomText}
            placeholder={t(locale, "card.customPlaceholder")}
            placeholderTextColor={theme.colors.foregroundMuted}
            editable={!isLocked}
            returnKeyType="send"
            onSubmitEditing={() => void handleCustomSubmit()}
            accessibilityLabel={t(locale, "card.customAria")}
            style={[styles.textInput, isLocked ? styles.optionDimmed : null]}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t(locale, "card.sendAria")}
            disabled={!canSendCustom}
            onPress={() => void handleCustomSubmit()}
            style={[styles.sendBtn, !canSendCustom ? styles.sendBtnDisabled : null]}
          >
            <Text style={[styles.sendBtnText, !canSendCustom ? styles.sendBtnTextDisabled : null]}>
              {t(locale, "card.send")}
            </Text>
          </Pressable>
        </View>
      ) : null}

      {errorMsg ? <Text style={styles.errorText}>{errorMsg}</Text> : null}
    </View>
  );
}
