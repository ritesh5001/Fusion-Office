/**
 * Tools the mobile app leaves out of its list: they need something a phone's
 * web view doesn't have. The website still lists them.
 */
export const HIDDEN_IN_APP: ReadonlySet<string> = new Set([
  "screen-recorder", // Android's web view has no screen capture (getDisplayMedia).
  "folder-inspector", // Web views ignore folder pickers (webkitdirectory).
]);
