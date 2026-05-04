import fs from "node:fs/promises";
import path from "node:path";
import { ROOT_DIR } from "./paths.js";

export const CHARACTERS_FILE = path.join(ROOT_DIR, "characters.json");
const DEFAULT_ACCENTS = ["#2ba37a", "#c84642", "#3a8fb7", "#7b6cff"];

function fileStem(fileName) {
  return path.basename(String(fileName || ""), path.extname(String(fileName || "")));
}

function asNumber(value, fallback) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric : fallback;
}

function normalizeGeneration(raw = {}) {
  return {
    ...(raw.steps !== undefined ? { steps: asNumber(raw.steps, 28) } : {}),
    ...(raw.sampler ? { sampler: String(raw.sampler) } : {}),
    ...(raw.scheduler ? { scheduler: String(raw.scheduler) } : {}),
    ...(raw.cfgScale !== undefined ? { cfgScale: asNumber(raw.cfgScale, 5) } : {}),
    ...(raw.clipSkip !== undefined ? { clipSkip: asNumber(raw.clipSkip, 2) } : {}),
    ...(raw.hiresUpscaler ? { hiresUpscaler: String(raw.hiresUpscaler) } : {})
  };
}

function normalizeCharacter(raw, index) {
  const fileName = raw.file_name || raw.fileName || raw.file || `${raw.id}.safetensors`;
  const weight = raw.weight || {};
  const triggerWord = raw.trigger_word || raw.triggerWord || "";

  return {
    id: String(raw.id || fileStem(fileName) || `character-${index + 1}`),
    name: String(raw.name || raw.nome || fileStem(fileName)),
    preview: String(raw.preview || raw.preview_image || ""),
    fileName: String(fileName),
    loraName: String(raw.lora_name || raw.loraName || fileStem(fileName)),
    triggerWord: String(triggerWord),
    tags: Array.isArray(raw.tags) ? raw.tags.map(String).filter(Boolean) : [],
    negativePrompt: String(raw.negative_prompt || raw.negativePrompt || ""),
    defaultWeight: asNumber(weight.default ?? raw.default_weight ?? raw.defaultWeight, 0.9),
    weightMin: asNumber(weight.min ?? raw.weight_min ?? raw.weightMin, 0.1),
    weightMax: asNumber(weight.max ?? raw.weight_max ?? raw.weightMax, 1.2),
    generation: normalizeGeneration(raw.generation || raw.technical_settings || {}),
    accent: raw.accent || DEFAULT_ACCENTS[index % DEFAULT_ACCENTS.length]
  };
}

export async function getCharacterLibrary() {
  const raw = await fs.readFile(CHARACTERS_FILE, "utf8");
  const data = JSON.parse(raw);
  return {
    loraBasePath: String(data.lora_base_path || data.loraBasePath || "LoRas"),
    characters: Array.isArray(data.characters)
      ? data.characters.map(normalizeCharacter)
      : []
  };
}

export async function getCharacters() {
  const library = await getCharacterLibrary();
  return library.characters;
}

export async function findCharacter(id) {
  const characters = await getCharacters();
  return characters.find((character) => character.id === id);
}
