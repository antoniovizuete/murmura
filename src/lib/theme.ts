export const THEMES = ["system", "light", "dark"] as const;
export type ThemePref = (typeof THEMES)[number];

let pref: ThemePref = "system";
// Created on first use so importing this module (e.g. from settings in tests) needs no DOM.
let systemDark: MediaQueryList | null = null;

const apply = () =>
  document.documentElement.classList.toggle("dark", pref === "dark" || (pref === "system" && !!systemDark?.matches));

/** "system" follows the macOS appearance, also when it changes while the app runs. */
export function setTheme(next: ThemePref) {
  if (!systemDark) {
    systemDark = window.matchMedia("(prefers-color-scheme: dark)");
    systemDark.addEventListener("change", apply);
  }
  pref = next;
  apply();
}
