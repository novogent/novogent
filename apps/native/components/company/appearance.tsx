import { hueName } from "@novogent/core";
import {
  COMPANY_NAME_MAX,
  useCompanyColour,
  useCompanyLogo,
  useCompanyLook,
  useCompanyNameForm,
} from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { BOT_HUES, hueHex } from "@novogent/tokens";
import { Button } from "@novogent/ui-native/components/button";
import { Field } from "@novogent/ui-native/components/field";
import { ListGroup } from "@novogent/ui-native/components/list";
import { Text } from "@novogent/ui-native/components/text";
import { View } from "react-native";

import { ColourEntry } from "@/components/colour-entry";
import { WorkspaceMark } from "@/components/marks";
import { RadioGrid } from "@/components/radio-grid";
import { PictureChoice } from "@/components/settings/picture-choice";

export { useCompanyLook };

/** The name the company's owner gave it, null while it has none. */
export function useCompanyName(): string | null {
  return useCompanyLook()?.name ?? null;
}

/** The owner's name for the company, which the menu and the Company page show. */
export function CompanyName() {
  const look = useCompanyLook();
  if (look === null) return null;
  // Keyed on the stored name, so a name saved elsewhere starts the field over.
  return <NameForm key={look.name ?? ""} saved={look.name ?? ""} />;
}

function NameForm({ saved }: { saved: string }) {
  const { t } = useTranslation();
  const { draft, setDraft, changed, busy, failed, save } = useCompanyNameForm(saved);
  return (
    <View className="gap-3 rounded-3xl bg-elevated p-4 shadow-card">
      <Field
        testID="company-name"
        label={t("settings.company.name")}
        hint={t("settings.company.nameHint")}
        error={failed ? t("settings.company.nameFailed") : undefined}
        autoComplete="organization"
        returnKeyType="done"
        maxLength={COMPANY_NAME_MAX}
        value={draft}
        onChangeText={setDraft}
        onSubmitEditing={save}
      />
      <Button
        testID="save-company-name"
        variant="primary"
        size="lg"
        disabled={!changed}
        busy={busy}
        onPress={save}
      >
        {t("settings.company.saveName")}
      </Button>
    </View>
  );
}

/** The owner's choice of the company's colour, from the palette or their own, which everyone sees. */
export function CompanyColour() {
  const { t } = useTranslation();
  const { look, failed, pickHue, pickColour } = useCompanyColour();
  if (look === null) return null;
  const { hue, colour } = look;
  return (
    <View className="gap-1.5">
      <ListGroup title={t("settings.appearance.companyColour")}>
        <View className="gap-2 p-3">
          <RadioGrid
            legend={t("settings.appearance.companyColour")}
            options={BOT_HUES}
            // A colour of the owner's own checks no palette hue.
            value={colour === null ? hue : -1}
            onChange={pickHue}
            label={(option) => t(`botEditor.colours.${hueName(option)}`)}
            render={(option, selected) => (
              <View
                className={`size-9 items-center justify-center rounded-full border-2 ${selected ? "border-ink" : "border-transparent"}`}
              >
                <View
                  className="size-5.5 rounded-full"
                  style={{ backgroundColor: hueHex(option) }}
                />
              </View>
            )}
          />
          <ColourEntry
            colour={colour ?? hueHex(hue)}
            chosen={colour !== null}
            onPick={pickColour}
          />
        </View>
      </ListGroup>
      <Text
        size="footnote"
        tone={failed ? "danger" : "ink-2"}
        accessibilityRole={failed ? "alert" : undefined}
        accessibilityLiveRegion={failed ? "polite" : undefined}
        className="px-1"
      >
        {t(
          failed
            ? "settings.appearance.companyColourFailed"
            : "settings.appearance.companyColourNote",
        )}
      </Text>
    </View>
  );
}

/** The owner's logo for the company, which everyone sees beside its colour. */
export function CompanyLogo() {
  const { t } = useTranslation();
  const { look, busy, failed, pick } = useCompanyLogo();
  if (look === null) return null;
  return (
    <PictureChoice
      label={t("settings.appearance.companyLogo")}
      action="company-logo"
      fit="contain"
      chosen={look.logo !== null}
      saving={busy}
      failed={failed ? t("settings.appearance.companyLogoFailed") : null}
      note={t("settings.appearance.companyLogoNote")}
      onPick={pick}
      mark={<WorkspaceMark look={look} size={64} />}
    />
  );
}
