import { useState } from "react";
import { View } from "react-native";
import Animated, { FadeInDown } from "react-native-reanimated";
import { ChevronDown, ChevronRight } from "lucide-react-native";
import { C } from "@/theme";
import type { PlainReport } from "@shared/processors/pdfReports";
import { PressScale, T } from "./ui";

const TONE = {
  ok: { bg: "#e6f3d8", fg: C.successInk },
  warn: { bg: "#fbeccf", fg: "#7a4b00" },
  info: { bg: C.paperSunken, fg: C.paperText },
} as const;

/** A tool's findings about a file (page sizes, fonts, version), on the light result card. */
export function ReportCard({ report, file, onAgain }: { report: PlainReport; file?: string; onAgain: () => void }) {
  return (
    <Animated.View entering={FadeInDown.duration(300)} style={{ gap: 10 }}>
      {file && (
        <T weight="semibold" numberOfLines={1} style={{ fontSize: 14, color: C.paperMuted }}>
          {file}
        </T>
      )}
      {report.alerts?.map((a, i) => (
        <View key={i} accessibilityRole={a.tone === "warn" ? "alert" : undefined} style={{ borderRadius: 14, backgroundColor: TONE[a.tone].bg, paddingHorizontal: 14, paddingVertical: 11 }}>
          <T weight="medium" style={{ fontSize: 14, lineHeight: 20, color: TONE[a.tone].fg }}>{a.text}</T>
        </View>
      ))}
      {report.sections.map((s, i) => (
        <Section key={`${s.title}-${i}`} title={s.title} rows={s.rows} collapsed={!!s.collapsed} />
      ))}
      <PressScale onPress={onAgain} style={{ marginTop: 4, alignSelf: "flex-start", height: 40, paddingHorizontal: 18, borderRadius: 20, backgroundColor: C.inkDeep, justifyContent: "center" }}>
        <T weight="semibold" style={{ fontSize: 13.5, color: "#fff" }}>Check another file</T>
      </PressScale>
    </Animated.View>
  );
}

function Section({ title, rows, collapsed }: { title: string; rows: [string, string][]; collapsed: boolean }) {
  const [open, setOpen] = useState(!collapsed);
  const Chevron = open ? ChevronDown : ChevronRight;
  return (
    <View style={{ borderRadius: 14, backgroundColor: "#fff", borderWidth: 1, borderColor: C.paperLine, overflow: "hidden" }}>
      <PressScale onPress={() => setOpen((v) => !v)} accessibilityRole="button" accessibilityState={{ expanded: open }} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 12, paddingVertical: 10 }}>
        <Chevron size={16} color={C.paperIcon} />
        <T weight="semibold" numberOfLines={1} style={{ flex: 1, fontSize: 14, color: C.ink }}>{title}</T>
        {!open && <T style={{ fontSize: 12, color: C.paperSubtle }}>{rows.length}</T>}
      </PressScale>
      {open &&
        rows.map(([k, v], i) => (
          <View key={`${k}-${i}`} style={{ flexDirection: "row", gap: 12, paddingHorizontal: 12, paddingVertical: 8, borderTopWidth: 1, borderColor: C.paperLine }}>
            <T style={{ flex: 1, fontSize: 13, color: C.paperMuted }}>{k}</T>
            <T weight="medium" style={{ flex: 1.3, fontSize: 13, color: C.paperText, textAlign: "right" }}>{v}</T>
          </View>
        ))}
    </View>
  );
}
