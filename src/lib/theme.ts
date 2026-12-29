/** Runs before the first paint, so neither the theme nor the side panel jumps. Fixed text, no user data. */
export const bootScript = `try{var s=localStorage,t=s.getItem("theme"),w=parseInt(s.getItem("inspector")),e=document.documentElement,d=t==="dark"||(t!=="light"&&matchMedia("(prefers-color-scheme: dark)").matches);e.classList.toggle("dark",d);e.style.colorScheme=d?"dark":"light";if(w>=320&&w<=640)e.style.setProperty("--inspector",w+"px")}catch(_){}`;

export type Theme = "system" | "light" | "dark";

export const getTheme = (): Theme => {
  try { const t = localStorage.getItem("theme"); return t === "dark" || t === "light" ? t : "system"; } catch { return "system"; }
};

export function setTheme(theme: Theme) {
  try { if (theme === "system") localStorage.removeItem("theme"); else localStorage.setItem("theme", theme); } catch { /* lasts for this visit */ }
  const dark = theme === "dark" || (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.classList.toggle("dark", dark);
  document.documentElement.style.colorScheme = dark ? "dark" : "light";
  window.dispatchEvent(new Event("themechange"));
}
