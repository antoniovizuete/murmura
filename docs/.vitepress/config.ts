import { defineConfig } from "vitepress";

const repo = "https://github.com/antoniovizuete/murmura";

export default defineConfig({
  title: "Murmura",
  base: "/murmura/",
  cleanUrls: true,
  lastUpdated: true,
  head: [["link", { rel: "icon", type: "image/png", href: "/murmura/logo.png" }]],
  themeConfig: {
    logo: "/logo.png",
    socialLinks: [{ icon: "github", link: repo }],
    search: { provider: "local" },
  },
  locales: {
    root: {
      label: "English",
      lang: "en",
      description: "Clone voices, use preset voices or design new ones with Qwen3-TTS on your Mac or Windows PC.",
      themeConfig: {
        nav: [
          { text: "Guide", link: "/guide/install" },
          { text: "Download", link: `${repo}/releases/latest` },
        ],
        sidebar: [
          {
            text: "Get started",
            items: [
              { text: "Install", link: "/guide/install" },
              { text: "First steps", link: "/guide/getting-started" },
            ],
          },
          {
            text: "Modes",
            items: [
              { text: "Clone a voice", link: "/guide/clone-voice" },
              { text: "Preset voices", link: "/guide/preset-voices" },
              { text: "Design a voice", link: "/guide/voice-design" },
              { text: "Projects", link: "/guide/projects" },
            ],
          },
          {
            text: "More",
            items: [
              { text: "Advanced options", link: "/guide/advanced" },
              { text: "Troubleshooting", link: "/guide/troubleshooting" },
            ],
          },
        ],
      },
    },
    es: {
      label: "Español",
      lang: "es",
      link: "/es/",
      description: "Clona voces, usa voces predefinidas o diseña voces nuevas con Qwen3-TTS en tu Mac o PC con Windows.",
      themeConfig: {
        nav: [
          { text: "Guía", link: "/es/guide/install" },
          { text: "Descargar", link: `${repo}/releases/latest` },
        ],
        sidebar: [
          {
            text: "Empezar",
            items: [
              { text: "Instalación", link: "/es/guide/install" },
              { text: "Primeros pasos", link: "/es/guide/getting-started" },
            ],
          },
          {
            text: "Modos",
            items: [
              { text: "Clonar voz", link: "/es/guide/clone-voice" },
              { text: "Voces predefinidas", link: "/es/guide/preset-voices" },
              { text: "Diseñar voz", link: "/es/guide/voice-design" },
              { text: "Proyectos", link: "/es/guide/projects" },
            ],
          },
          {
            text: "Más",
            items: [
              { text: "Opciones avanzadas", link: "/es/guide/advanced" },
              { text: "Solución de problemas", link: "/es/guide/troubleshooting" },
            ],
          },
        ],
        outline: { label: "En esta página" },
        docFooter: { prev: "Anterior", next: "Siguiente" },
        lastUpdated: { text: "Actualizado" },
        darkModeSwitchLabel: "Apariencia",
        sidebarMenuLabel: "Menú",
        returnToTopLabel: "Volver arriba",
      },
    },
  },
});
