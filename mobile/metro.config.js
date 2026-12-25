// The app shares the website's tool registry and search (client/src/lib/tools)
// its pure image size math (client/src/lib/image) and the PDF helpers its
// inspectors use (client/src/lib/pdf), so none of them drift.
// Metro needs to watch those folders.
const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const config = getDefaultConfig(__dirname);
config.watchFolders = [...(config.watchFolders ?? []), path.resolve(__dirname, "../client/src/lib/tools"), path.resolve(__dirname, "../client/src/lib/image"), path.resolve(__dirname, "../client/src/lib/pdf"), path.resolve(__dirname, "../client/src/lib/media")];

// tslib's "import" entry (modules/index.js) default-imports its UMD build, which
// has no default export on web ("Cannot destructure '__extends' of tslib.default").
// pdf-lib pulls in tslib, so point every tslib import at its plain ES module build,
// which exports the helpers by name. Resolved from the importer, so pdf-lib keeps
// its own nested tslib 1.x.
const CLIENT = path.resolve(__dirname, "../client") + path.sep;
config.resolver.resolveRequest = (context, moduleName, platform) => {
  if (moduleName === "tslib") {
    // tslib's main file (tslib.js) sits next to tslib.es6.js in every version.
    const main = require.resolve("tslib", { paths: [path.dirname(context.originModulePath)] });
    return { type: "sourceFile", filePath: path.join(path.dirname(main), "tslib.es6.js") };
  }
  // Packages imported by the shared website code (pdf-lib in the PDF inspectors)
  // come from the app's own node_modules: one copy, and Metro can see it.
  const bare = !moduleName.startsWith(".") && !moduleName.startsWith("/") && !moduleName.startsWith("@shared");
  if (bare && context.originModulePath.startsWith(CLIENT)) {
    return context.resolveRequest({ ...context, originModulePath: path.join(__dirname, "package.json") }, moduleName, platform);
  }
  return context.resolveRequest(context, moduleName, platform);
};

module.exports = config;
