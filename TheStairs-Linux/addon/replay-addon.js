/* Replay addon preset — loaded by the game from the addon folder. */
window.ADDON_PRESETS = window.ADDON_PRESETS || [];
window.ADDON_PRESETS.push({
  id: "replay",
  name: "Replay addon",
  icon: "▶",
  version: 1,
  panel: "addonReplay",
  description: "Record gameplay and watch it back like a video — scrub, pause, A/B loop, and free cam.",
  folder: "addon/replay-addon.json"
});
