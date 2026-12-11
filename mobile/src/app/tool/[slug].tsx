import { useLocalSearchParams } from "expo-router";
import { View } from "react-native";
import { C } from "@/theme";
import { NATIVE } from "@/lib/native";
import { toolBySlug } from "@/lib/tools";
import { ToolRunnerScreen } from "@/components/ToolRunnerScreen";
import { WebTool } from "@/components/WebTool";
import { ViewerTool } from "@/components/ViewerTool";
import { VoiceRecorder } from "@/components/VoiceRecorder";
import { BackHeader, Screen } from "@/components/Screen";
import { T } from "@/components/ui";

export { CrashScreen as ErrorBoundary } from "@/components/CrashScreen";

/** A tool: native when the app has it, otherwise the website's version inside the app. */
export default function ToolScreen() {
  const { slug, staged } = useLocalSearchParams<{ slug: string; staged?: string }>();
  const tool = toolBySlug(slug);
  if (!tool)
    return (
      <Screen tabs={false}>
        <BackHeader />
        <View style={{ marginTop: 40, alignItems: "center" }}>
          <T weight="semibold" style={{ fontSize: 17 }}>Tool not found</T>
          <T style={{ marginTop: 6, color: C.fgMuted }}>It may have moved. Try the Tools tab.</T>
        </View>
      </Screen>
    );
  if (tool.category === "view") return <ViewerTool tool={tool} />;
  if (tool.slug === "voice-recorder") return <VoiceRecorder tool={tool} />;
  const native = NATIVE[tool.slug];
  return native ? <ToolRunnerScreen tool={tool} native={native} useStaged={staged === "1"} /> : <WebTool tool={tool} useStaged={staged === "1"} />;
}
