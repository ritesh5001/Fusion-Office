// Makes every Android library module build with the project's NDK.
//
// Some modules (expo-updates) compile C++ without naming an NDK, so the Android
// Gradle plugin falls back to its own default (27.0.x) and tries to download it,
// while the app and everything else use the project's ndkVersion (27.1.x).
// One NDK for all modules: no second ~1 GB download, no build stuck on it.
const { withProjectBuildGradle } = require("expo/config-plugins");

const MARK = "// fusion-office: shared NDK";

const BLOCK = `
${MARK}
subprojects { p ->
  p.plugins.withId("com.android.library") {
    p.android.ndkVersion = rootProject.ext.has("ndkVersion") ? rootProject.ext.ndkVersion : p.android.ndkVersion
  }
}
`;

module.exports = function withSharedNdk(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (!cfg.modResults.contents.includes(MARK)) cfg.modResults.contents += BLOCK;
    return cfg;
  });
};
