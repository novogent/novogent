import { connectionName } from "@novogent/core";
import { useConnectionTools } from "@novogent/core/queries";
import { useTranslation } from "@novogent/i18n";
import { Button } from "@novogent/ui-native/components/button";
import { ListGroup, Row } from "@novogent/ui-native/components/list";
import { ListSkeleton, LoadError, Notice } from "@novogent/ui-native/components/states";
import { Switch } from "@novogent/ui-native/components/switch";
import { Text } from "@novogent/ui-native/components/text";
import { Wrench } from "lucide-react-native";
import { useState } from "react";
import { View } from "react-native";

interface ToolsProps {
  botId: string;
  name: string;
  connection: string;
  canChange: boolean;
}

/**
 * Which of a connection's tools the Bot gets, a switch each. The list opens on request, because
 * reading it connects to the service.
 */
export function ConnectionTools(props: ToolsProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  if (open) return <Tools {...props} />;
  return (
    <ListGroup title={t("connections.tools.title", { name: props.name })}>
      <Row
        testID="connection-tools"
        title={t("connections.tools.show")}
        onPress={() => setOpen(true)}
      />
    </ListGroup>
  );
}

function Tools({ botId, name, connection, canChange }: ToolsProps) {
  const { t } = useTranslation();
  const service = connectionName(connection);
  const { offer, problem, switchTool, switchLater, switchAll } = useConnectionTools({
    botId,
    name,
    connection,
  });

  if (offer.isPending)
    return (
      <View className="gap-1.5">
        <Text size="footnote" tone="ink-2" accessibilityLiveRegion="polite" className="px-1">
          {t("connections.tools.loading", { service })}
        </Text>
        <ListSkeleton rows={4} />
      </View>
    );
  if (problem !== null || !offer.data)
    return (
      <LoadError
        message={problem ?? t("connections.detail.checkDown", { service })}
        onRetry={() => void offer.refetch()}
      />
    );

  const { data } = offer;
  const on = data.tools.filter((tool) => tool.on).length;
  const all = data.tools.length;
  if (all === 0) return <Notice icon={Wrench}>{t("connections.tools.none", { service })}</Notice>;

  return (
    <View className="gap-4">
      <ListGroup
        title={t("connections.tools.title", { name })}
        aside={t("connections.tools.chosen", { on, count: all })}
        footer={canChange ? t("connections.tools.note", { name }) : undefined}
      >
        {data.tools.map((tool) => (
          <Row
            key={tool.name}
            title={tool.name}
            subtitle={tool.description || undefined}
            trailing={
              <Switch
                disabled={!canChange}
                checked={tool.on}
                label={tool.name}
                onCheckedChange={(next) => switchTool(tool.name, next)}
              />
            }
          />
        ))}
      </ListGroup>
      <ListGroup>
        <Row
          title={t("connections.tools.later", { service })}
          subtitle={t(data.later ? "connections.tools.laterOn" : "connections.tools.laterOff")}
          trailing={
            <Switch
              testID="connection-tools-later"
              disabled={!canChange}
              checked={data.later}
              label={t("connections.tools.later", { service })}
              onCheckedChange={switchLater}
            />
          }
        />
      </ListGroup>
      {canChange ? (
        <View className="flex-row flex-wrap gap-2">
          <Button size="sm" disabled={on === all} onPress={() => switchAll(true)}>
            {t("connections.tools.allOn")}
          </Button>
          <Button size="sm" disabled={on === 0} onPress={() => switchAll(false)}>
            {t("connections.tools.allOff")}
          </Button>
        </View>
      ) : null}
    </View>
  );
}
