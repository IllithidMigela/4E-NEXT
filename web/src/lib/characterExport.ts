import type { Entry } from "../data/types";
import { CATEGORY_LABELS } from "../data/labels";
import { loadCategory } from "../data/loaders";
import type { Character } from "../sheet/character";
import { findBaseItem, traitsText, type BaseItemKind } from "./baseitems";

export type CharacterExportMode = "standard" | "full";

export interface CharacterExportSummary {
  total: number;
  items: { category: string; label: string; count: number }[];
}

export interface BaseItemExport {
  id: string;
  kind: BaseItemKind;
  name: string;
  [key: string]: unknown;
}

export interface CharacterExportResources {
  version: 1;
  categories: Record<string, number>;
  entries: Entry[];
  baseItems: BaseItemExport[];
  unresolved: string[];
}

export interface CharacterExportFile {
  app: "4enext";
  format: 1;
  mode: CharacterExportMode;
  exportedAt: string;
  pages: {
    character: Character;
    reserve: { spellbook: string[]; backpack: string[] };
    overview: Record<string, never>;
    background: Character["creation"];
  };
  resources?: CharacterExportResources;
}

interface ResourceRef {
  id: string;
  category: string;
}

const SUMMARY_ORDER = [
  "power",
  "feat",
  "equipment",
  "ritual",
  "creature",
  "race",
  "class",
  "paragon-path",
  "epic-destiny",
  "theme",
  "baseItem",
];

const ENTRY_ORDER = [
  "race",
  "class",
  "paragon-path",
  "epic-destiny",
  "theme",
  "power",
  "feat",
  "equipment",
  "gear",
  "ritual",
  "creature",
];

function idRefs(char: Character): ResourceRef[] {
  const refs = new Map<string, ResourceRef>();
  const add = (category: string, id?: string | null) => {
    if (!id) return;
    const key = category + "\u0000" + id;
    if (!refs.has(key)) refs.set(key, { category, id });
  };
  const addAll = (category: string, ids?: (string | undefined | null)[]) => {
    for (const id of ids ?? []) add(category, id);
  };

  add("race", char.raceId);
  add("race", char.subraceId);
  add("class", char.classId);
  add("class", char.classId2);
  add("paragon-path", char.paragonPathId);
  add("epic-destiny", char.epicDestinyId);
  add("theme", char.themeId);

  for (const ids of Object.values(char.powerSlots ?? {})) addAll("power", ids);
  addAll("power", char.spellbook);
  addAll("power", char.classGrantedPowerIds);
  addAll("power", char.raceGrantedPowerIds);
  addAll("power", char.raceAutoGrantedPowerIds);
  addAll("power", char.themeGrantedPowerIds);
  for (const ids of Object.values(char.featGrantedPowerIds ?? {})) addAll("power", ids);

  addAll("feat", char.featSlots);
  addAll("feat", char.classGrantedFeatIds);

  addAll("equipment", char.equipmentSlots);
  addAll("equipment", char.otherSlots);
  addAll("equipment", char.consumableSlots);
  addAll("equipment", char.wondrousSlots);
  addAll("equipment", char.companionSlots);
  addAll("equipment", char.backpack);
  addAll("equipment", char.freeItemIds);
  for (const item of char.adventureItems ?? []) add("gear", item.id);

  addAll("ritual", char.ritualSlots);
  addAll("ritual", char.classGrantedRitualIds);
  addAll("ritual", char.ritualFreeIds);

  addAll("creature", char.companionBeastSlots);

  return [...refs.values()];
}

function baseItemIds(char: Character): string[] {
  return [...new Set(Object.values(char.baseItems ?? {}).filter((id): id is string => !!id))];
}

function buildBaseItems(char: Character): BaseItemExport[] {
  const out: BaseItemExport[] = [];
  for (const id of baseItemIds(char)) {
    const found = findBaseItem(id);
    if (!found) continue;
    const data = found.weapon ?? found.armor ?? found.shield ?? found.implement;
    if (!data) continue;
    out.push({
      id,
      kind: found.kind,
      ...data,
      ...(found.weapon ? { traitsText: traitsText(found.weapon.traits) } : {}),
    });
  }
  return out;
}

export function summarizeCharacterResources(char: Character): CharacterExportSummary {
  const seen = new Map<string, string>();
  for (const ref of idRefs(char)) {
    if (!seen.has(ref.id)) seen.set(ref.id, ref.category);
  }

  const counts = new Map<string, number>();
  for (const category of seen.values()) {
    const key = category === "gear" ? "equipment" : category;
    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  const bases = baseItemIds(char).length;
  if (bases > 0) counts.set("baseItem", bases);

  const items = [...counts.entries()]
    .sort((a, b) => {
      const ai = SUMMARY_ORDER.indexOf(a[0]);
      const bi = SUMMARY_ORDER.indexOf(b[0]);
      return (ai < 0 ? SUMMARY_ORDER.length : ai) - (bi < 0 ? SUMMARY_ORDER.length : bi);
    })
    .map(([category, count]) => ({
      category,
      label: category === "baseItem" ? "基础件" : (CATEGORY_LABELS[category] ?? category),
      count,
    }));

  return { total: seen.size + bases, items };
}

function compareEntries(a: Entry, b: Entry): number {
  const ai = ENTRY_ORDER.indexOf(a.category);
  const bi = ENTRY_ORDER.indexOf(b.category);
  const byCategory = (ai < 0 ? ENTRY_ORDER.length : ai) - (bi < 0 ? ENTRY_ORDER.length : bi);
  if (byCategory !== 0) return byCategory;
  return a.name.localeCompare(b.name, "zh-CN");
}

async function collectResources(char: Character): Promise<CharacterExportResources> {
  const refs = idRefs(char);
  const categories = new Set(refs.map((ref) => ref.category));
  if (categories.has("equipment") || categories.has("gear")) {
    categories.add("equipment");
    categories.add("gear");
  }

  const maps = new Map<string, Map<string, Entry>>();
  await Promise.all(
    [...categories].map(async (category) => {
      const entries = await loadCategory(category);
      maps.set(category, new Map(entries.map((entry) => [entry.id, entry])));
    }),
  );

  const found = new Map<string, Entry>();
  const unresolved = new Set<string>();
  for (const ref of refs) {
    const order = [
      ref.category,
      ...(ref.category === "equipment" ? ["gear"] : ref.category === "gear" ? ["equipment"] : []),
      ...categories,
    ];
    let entry: Entry | undefined;
    for (const category of order) {
      entry = maps.get(category)?.get(ref.id);
      if (entry) break;
    }
    if (entry) found.set(entry.id, entry);
    else unresolved.add(ref.id);
  }

  const entries = [...found.values()].sort(compareEntries);
  const counts: Record<string, number> = {};
  for (const entry of entries) counts[entry.category] = (counts[entry.category] ?? 0) + 1;
  const baseItems = buildBaseItems(char);
  if (baseItems.length > 0) counts.baseItem = baseItems.length;

  return {
    version: 1,
    categories: counts,
    entries,
    baseItems,
    unresolved: [...unresolved].sort(),
  };
}

export async function buildCharacterExport(
  char: Character,
  mode: CharacterExportMode,
): Promise<CharacterExportFile> {
  const data: CharacterExportFile = {
    app: "4enext",
    format: 1,
    mode,
    exportedAt: new Date().toISOString(),
    pages: {
      character: char,
      reserve: { spellbook: char.spellbook ?? [], backpack: char.backpack ?? [] },
      overview: {},
      background: char.creation ?? {},
    },
  };

  if (mode === "standard") return data;
  return { ...data, resources: await collectResources(char) };
}

export function characterExportFileName(char: Character, mode: CharacterExportMode): string {
  const base = (char.name || "角色").replace(/[\\/:*?"<>|]/g, "_").trim() || "角色";
  return base + (mode === "full" ? "-全量" : "") + ".json";
}
