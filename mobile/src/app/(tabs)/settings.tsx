import { useEffect, useState } from "react";
import { Image, Linking, Switch, View } from "react-native";
import { router } from "expo-router";
import { crashReportsOn, setCrashReports } from "@/lib/crash";
import Constants from "expo-constants";
import { ChevronRight, ExternalLink, Heart, Server, ShieldCheck, Sparkles, type LucideIcon } from "lucide-react-native";
import { C } from "@/theme";
import { useMotion } from "@/lib/motion";
import { WEB_URL } from "@/lib/tools";
import { useTesters } from "@/lib/testers";
import { Screen } from "@/components/Screen";
import { CoffeeCard } from "@/components/Coffee";
import { Eyebrow, PressScale, T } from "@/components/ui";

const PRIVACY: { icon: LucideIcon; tint: string; title: string; text: string }[] = [
  { icon: ShieldCheck, tint: C.accent, title: "On your device", text: "Most tools open, change and save the file right on your phone. Nothing is uploaded." },
  { icon: Server, tint: C.amber, title: "Converted on our server", text: "Word, Excel and PowerPoint to PDF are converted on our server and deleted straight after." },
  { icon: Sparkles, tint: C.brand300, title: "With AI", text: "AI tools send only the document's text to our AI provider. Nothing is stored." },
];

function Row({ children }: { children: React.ReactNode }) {
  return <View style={{ borderRadius: 18, backgroundColor: C.surface, borderWidth: 1, borderColor: C.line, padding: 14 }}>{children}</View>;
}

export default function Settings() {
  const { reduced, setReduced } = useMotion();
  const { testers } = useTesters();
  const [reports, setReports] = useState(true);
  useEffect(() => void crashReportsOn().then(setReports), []);
  return (
    <Screen>
      <T weight="display" header style={{ marginTop: 8, fontSize: 28, letterSpacing: -0.9 }}>Settings</T>

      <Eyebrow style={{ marginTop: 24, marginBottom: 8 }}>Motion</Eyebrow>
      <Row>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <View style={{ flex: 1 }}>
            <T weight="semibold" style={{ fontSize: 15 }}>Reduce motion</T>
            <T style={{ marginTop: 2, fontSize: 12.5, color: C.fgMuted }}>Stops floating icons, glow loops and flourishes. Progress and results still show clearly.</T>
          </View>
          <Switch value={reduced} onValueChange={setReduced} trackColor={{ true: C.accent, false: C.lineStrong }} thumbColor={reduced ? C.onAccent : C.switchThumb} accessibilityLabel="Reduce motion" />
        </View>
      </Row>

      <Eyebrow style={{ marginTop: 24, marginBottom: 8 }}>Privacy</Eyebrow>
      <View style={{ gap: 8 }}>
        <Row>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ flex: 1 }}>
              <T weight="semibold" style={{ fontSize: 15 }}>Send crash reports</T>
              <T style={{ marginTop: 2, fontSize: 12.5, lineHeight: 18, color: C.fgMuted }}>If the app breaks, send us what went wrong (the error, the screen, app version and phone model) so we can fix it. Never your files.</T>
            </View>
            <Switch value={reports} onValueChange={(v) => (setReports(v), void setCrashReports(v))} trackColor={{ true: C.accent, false: C.lineStrong }} thumbColor={reports ? C.onAccent : C.switchThumb} accessibilityLabel="Send crash reports" />
          </View>
        </Row>
        {PRIVACY.map((p) => (
          <Row key={p.title}>
            <View style={{ flexDirection: "row", gap: 12 }}>
              <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: C.raised, alignItems: "center", justifyContent: "center" }}>
                <p.icon size={18} color={p.tint} />
              </View>
              <View style={{ flex: 1 }}>
                <T weight="semibold" style={{ fontSize: 14.5 }}>{p.title}</T>
                <T style={{ marginTop: 2, fontSize: 12.5, lineHeight: 18, color: C.fgMuted }}>{p.text}</T>
              </View>
            </View>
          </Row>
        ))}
      </View>

      <Eyebrow style={{ marginTop: 24, marginBottom: 8 }}>About</Eyebrow>
      <PressScale accessibilityRole="button" accessibilityLabel="Special thanks to our early testers" onPress={() => router.push("/thanks")} style={{ marginBottom: 8 }}>
        <Row>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View style={{ width: 36, height: 36, borderRadius: 11, backgroundColor: C.raised, alignItems: "center", justifyContent: "center" }}>
              <Heart size={18} color={C.heart} fill={C.heart} />
            </View>
            <View style={{ flex: 1 }}>
              <T weight="semibold" style={{ fontSize: 15 }}>Special thanks</T>
              <T style={{ marginTop: 2, fontSize: 12.5, color: C.fgMuted }}>The early testers who helped build this app</T>
            </View>
            {/* A peek at who's inside, from the cached list. */}
            <View style={{ flexDirection: "row" }}>
              {(testers ?? []).slice(0, 3).map((t, i) => (
                <Image key={t.id} source={{ uri: t.photo }} style={{ width: 26, height: 26, borderRadius: 13, marginLeft: i ? -8 : 0, borderWidth: 2, borderColor: C.surface, backgroundColor: C.raised }} />
              ))}
            </View>
            <ChevronRight size={17} color={C.fgMuted} />
          </View>
        </Row>
      </PressScale>
      <PressScale accessibilityRole="link" onPress={() => Linking.openURL(WEB_URL)}>
        <Row>
          <View style={{ flexDirection: "row", alignItems: "center" }}>
            <T weight="semibold" style={{ flex: 1, fontSize: 15 }}>Open fusionoffice.online</T>
            <ExternalLink size={17} color={C.fgMuted} />
          </View>
        </Row>
      </PressScale>

      <Eyebrow style={{ marginTop: 24, marginBottom: 8 }}>Support</Eyebrow>
      <CoffeeCard />

      <View style={{ marginTop: 28, alignItems: "center", gap: 10 }}>
        <PressScale accessibilityRole="link" accessibilityLabel="Made with love by NextGen Fusion" onPress={() => Linking.openURL("https://www.nextgenfusiontech.com")} style={{ flexDirection: "row", alignItems: "center", gap: 6, borderRadius: 99, borderWidth: 1, borderColor: "rgba(255,255,255,0.1)", backgroundColor: "rgba(255,255,255,0.04)", paddingHorizontal: 16, paddingVertical: 9, shadowColor: C.brand500, shadowOpacity: 0.4, shadowRadius: 14 }}>
          <T style={{ fontSize: 14, color: C.fgMuted }}>Made with</T>
          <Heart size={15} color={C.heart} fill={C.heart} />
          <T style={{ fontSize: 14, color: C.fgMuted }}>by</T>
          <T weight="bold" style={{ fontSize: 14, color: C.accent }}>NextGen Fusion</T>
        </PressScale>
        <T style={{ fontSize: 12, color: C.fgSubtle }}>Fusion Office {Constants.expoConfig?.version ?? ""} · No sign-up. No watermarks.</T>
      </View>
    </Screen>
  );
}
