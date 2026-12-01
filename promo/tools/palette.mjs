// 用项目自己的 @material/material-color-utilities 生成 12 个种子色（色轮上每 30° 一个），
// 以及每个色在 TonalSpot 明色方案下的实际 UI 颜色。输出 JSON / CSS 供宣传图取用。
import { pathToFileURL } from "node:url";
import { writeFileSync, mkdirSync } from "node:fs";

const M = await import(pathToFileURL("D:/4e KCC/web/node_modules/@material/material-color-utilities/index.js").href);
const { Hct, hexFromArgb, argbFromHex, SchemeTonalSpot, MaterialDynamicColors } = M;

// 色轮 12 等分：首色 210°（蓝），每张图 +30°
const START_HUE = 210;
const CHROMA = 45;
const TONE = 50;

const PAGES = [
  { key: "sheet", label: "人物", en: "character-sheet" },
  { key: "overview", label: "速览", en: "combat-overview" },
  { key: "background", label: "背景", en: "backstory" },
  { key: "reserve", label: "储备", en: "reserve" },
  { key: "search", label: "词条", en: "wiki-entries" },
  { key: "learn", label: "规则", en: "rules" },
  { key: "ai", label: "AI", en: "ai-builder" },
  { key: "homebrew", label: "私设", en: "homebrew" },
  { key: "settings", label: "设置", en: "settings" },
  { key: "monsters", label: "怪物", en: "gm-monsters" },
  { key: "story", label: "故事", en: "gm-story" },
  { key: "review", label: "审阅", en: "gm-review" },
];

const ROLES = [
  "primary",
  "onPrimary",
  "primaryContainer",
  "secondary",
  "secondaryContainer",
  "tertiary",
  "tertiaryContainer",
  "surface",
  "surfaceContainerHigh",
  "outline",
  "onSurface",
  "error",
];

const items = PAGES.map((page, i) => {
  const hue = (START_HUE + i * 30) % 360;
  const seed = hexFromArgb(Hct.from(hue, CHROMA, TONE).toInt());
  const scheme = new SchemeTonalSpot(Hct.fromInt(argbFromHex(seed)), false, 0);
  const roles = {};
  for (const r of ROLES) roles[r] = hexFromArgb(MaterialDynamicColors[r].getArgb(scheme));
  return { index: i + 1, ...page, hue, seed, roles };
});

mkdirSync("D:/4e KCC/promo/palette", { recursive: true });
writeFileSync("D:/4e KCC/promo/palette/palette.json", JSON.stringify({ startHue: START_HUE, chroma: CHROMA, tone: TONE, variant: "tonal-spot", light: true, items }, null, 2));

const css = [":root {"];
items.forEach((it, i) => {
  css.push(`  /* ${String(i + 1).padStart(2, "0")} ${it.label} · hue ${it.hue}° */`);
  css.push(`  --seed-${String(i + 1).padStart(2, "0")}: ${it.seed};`);
  css.push(`  --primary-${String(i + 1).padStart(2, "0")}: ${it.roles.primary};`);
  css.push(`  --surface-${String(i + 1).padStart(2, "0")}: ${it.roles.surface};`);
});
css.push("}");
writeFileSync("D:/4e KCC/promo/palette/palette.css", css.join("\n") + "\n");

console.table(items.map((it) => ({ n: it.index, page: it.label, hue: it.hue, seed: it.seed, primary: it.roles.primary, surface: it.roles.surface, tert: it.roles.tertiaryContainer })));
