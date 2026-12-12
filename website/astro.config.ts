import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { docsSidebar } from "./src/sidebar.ts";
import { base, site } from "./src/site.ts";

const repository = "https://github.com/lucasacoutinho/sewed";

export default defineConfig({
  ...(site === undefined ? {} : { site }),
  base,
  prefetch: true,
  trailingSlash: "ignore",
  integrations: [
    starlight({
      title: "Sewed",
      description: "Build Electron and Electrobun apps with Effect and TypeScript.",
      favicon: "/favicon.svg",
      customCss: ["./src/styles/global.css"],
      components: {
        ThemeProvider: "./src/components/ThemeProvider.astro",
        Header: "./src/components/starlight/Header.astro",
        Sidebar: "./src/components/starlight/Sidebar.astro",
        MobileMenuFooter: "./src/components/starlight/MobileMenuFooter.astro",
        PageTitle: "./src/components/starlight/PageTitle.astro",
      },
      prerender: true,
      social: [{ icon: "github", label: "GitHub", href: repository }],
      sidebar: docsSidebar,
      pagination: true,
      credits: false,
    }),
  ],
});
