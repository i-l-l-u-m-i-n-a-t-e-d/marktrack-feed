// Source Serif 4, Source Sans 3 and Source Code Pro by Adobe (SIL OFL 1.1, see OFL.txt), served from this site.
import localFont from "next/font/local";

const serif = localFont({
  src: [{ path: "./source-serif-4-latin-opsz-normal.woff2", style: "normal" }, { path: "./source-serif-4-latin-wght-italic.woff2", style: "italic" }],
  weight: "200 900", display: "swap", variable: "--font-serif-latin", adjustFontFallback: "Times New Roman",
});
const sans = localFont({ src: "./source-sans-3-latin-wght-normal.woff2", weight: "200 900", display: "swap", variable: "--font-sans-latin", adjustFontFallback: "Arial" });
const mono = localFont({ src: "./source-code-pro-latin-wght-normal.woff2", weight: "200 900", display: "swap", preload: false, variable: "--font-mono-latin", adjustFontFallback: false });
// The loader accepts only literals, so the range is written out twice.
// Names like Łukasz need these. The browser downloads them only when such a letter is on the page.
const serifExt = localFont({ src: "./source-serif-4-latin-ext-wght-normal.woff2", weight: "200 900", display: "swap", preload: false, variable: "--font-serif-ext", adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113" }] });
const sansExt = localFont({ src: "./source-sans-3-latin-ext-wght-normal.woff2", weight: "200 900", display: "swap", preload: false, variable: "--font-sans-ext", adjustFontFallback: false, declarations: [{ prop: "unicode-range", value: "U+0100-02BA, U+02BD-02C5, U+02C7-02CC, U+02CE-02D7, U+1E00-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20C0, U+2113" }] });

export const fontVariables = [serif, sans, mono, serifExt, sansExt].map((font) => font.variable).join(" ");
