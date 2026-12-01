import { defineConfig } from "vitepress";

const repo = "https://github.com/antoniovizuete/murmura";

export default defineConfig({
  title: "Murmura",
  base: "/murmura/",
  cleanUrls: true,
  lastUpdated: true,
  themeConfig: {
    socialLinks: [{ icon: "github", link: repo }],
    search: { provider: "local" },
  },
  locales: {
    root: {
      label: "Español",
      lang: "es",
      description: "Clona voces, usa voces predefinidas o diseña voces nuevas con Qwen3-TTS en tu Mac.",
      themeConfig: {
        nav: [
          { text: "Guía", link: "/guia/instalacion" },
          { text: "Descargar", link: `${repo}/releases/latest` },
        ],
        sidebar: [
          {
            text: "Empezar",
            items: [
              { text: "Instalación", link: "/guia/instalacion" },
              { text: "Primeros pasos", link: "/guia/primeros-pasos" },
            ],
          },
          {
            text: "Modos",
            items: [
              { text: "Clonar voz", link: "/guia/clonar-voz" },
              { text: "Voces predefinidas", link: "/guia/voces-predefinidas" },
              { text: "Diseñar voz", link: "/guia/disenar-voz" },
            ],
          },
          {
            text: "Más",
            items: [
              { text: "Opciones avanzadas", link: "/guia/opciones-avanzadas" },
              { text: "Solución de problemas", link: "/guia/problemas" },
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
    en: {
      label: "English",
      lang: "en",
      link: "/en/",
      description: "Clone voices, use preset voices or design new ones with Qwen3-TTS on your Mac.",
      themeConfig: {
        nav: [
          { text: "Guide", link: "/en/guide/install" },
          { text: "Download", link: `${repo}/releases/latest` },
        ],
        sidebar: [
          {
            text: "Get started",
            items: [
              { text: "Install", link: "/en/guide/install" },
              { text: "First steps", link: "/en/guide/getting-started" },
            ],
          },
          {
            text: "Modes",
            items: [
              { text: "Clone a voice", link: "/en/guide/clone-voice" },
              { text: "Preset voices", link: "/en/guide/preset-voices" },
              { text: "Design a voice", link: "/en/guide/voice-design" },
            ],
          },
          {
            text: "More",
            items: [
              { text: "Advanced options", link: "/en/guide/advanced" },
              { text: "Troubleshooting", link: "/en/guide/troubleshooting" },
            ],
          },
        ],
      },
    },
  },
});
