import { defineEcConfig } from "@astrojs/starlight/expressive-code";

export default defineEcConfig({
  themes: ["github-dark", "github-light"],
  styleOverrides: {
    borderRadius: "8px",
    borderColor: "var(--sw-hairline-2)",
    codeBackground: "var(--sw-bg-sunk)",
    codeFontFamily: "var(--sw-font-mono)",
    codeFontSize: "0.845rem",
    codeLineHeight: "1.7",
    frames: {
      shadowColor: "transparent",
      editorTabBarBackground: "var(--sw-bg-nav)",
      editorActiveTabBackground: "var(--sw-bg-sunk)",
      editorActiveTabForeground: "var(--sw-fg-2)",
      terminalBackground: "var(--sw-bg-sunk)",
    },
  },
});
