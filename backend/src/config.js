import fs from "node:fs/promises";
import path from "node:path";
import { ROOT_DIR, resolveFromRoot } from "./paths.js";

const CONFIG_DIR = path.join(ROOT_DIR, "config");
const CONFIG_FILE = path.join(CONFIG_DIR, "app.config.json");

export const DEFAULT_CONFIG = {
  stableDiffusionApiUrl: "http://127.0.0.1:7860",
  modelPath: "models/Stable-diffusion/ponyDiffusionV6XL.safetensors",
  loraDirectory: "LoRas",
  outputDirectory: "outputs",
  defaultNegativePrompt: "low quality, worst quality, blurry, bad anatomy, extra fingers, watermark, text",
  generation: {
    width: 1024,
    height: 1024,
    steps: 28,
    cfgScale: 7,
    sampler: "DPM++ 2M Karras",
    scheduler: "Karras",
    clipSkip: 2,
    seed: -1,
    pipelineMode: "light",
    hiresScale: 2,
    denoisingStrength: 0.38,
    hiresSteps: 12,
    hiresUpscaler: "Latent",
    ultraTileSize: 512,
    ultraTileOverlap: 64
  }
};

const EDITABLE_KEYS = new Set([
  "stableDiffusionApiUrl",
  "modelPath",
  "loraDirectory",
  "outputDirectory",
  "defaultNegativePrompt",
  "generation"
]);

function mergeConfig(base, saved) {
  return {
    ...base,
    ...saved,
    generation: {
      ...base.generation,
      ...(saved?.generation || {})
    }
  };
}

export async function ensureProjectFolders(config = DEFAULT_CONFIG) {
  await fs.mkdir(resolveFromRoot(config.loraDirectory), { recursive: true });
  await fs.mkdir(resolveFromRoot(config.outputDirectory), { recursive: true });
  await fs.mkdir(resolveFromRoot("models/Stable-diffusion"), { recursive: true });
  await fs.mkdir(path.join(ROOT_DIR, "data"), { recursive: true });
}

export async function ensureConfigFile() {
  await fs.mkdir(CONFIG_DIR, { recursive: true });
  try {
    await fs.access(CONFIG_FILE);
  } catch {
    await fs.writeFile(CONFIG_FILE, `${JSON.stringify(DEFAULT_CONFIG, null, 2)}\n`, "utf8");
  }
}

export async function getConfig() {
  await ensureConfigFile();
  const raw = await fs.readFile(CONFIG_FILE, "utf8");
  const saved = JSON.parse(raw);
  const config = mergeConfig(DEFAULT_CONFIG, saved);
  await ensureProjectFolders(config);
  return config;
}

export async function updateConfig(partial) {
  const current = await getConfig();
  const clean = {};
  for (const [key, value] of Object.entries(partial || {})) {
    if (EDITABLE_KEYS.has(key)) clean[key] = value;
  }
  const next = mergeConfig(current, clean);
  await fs.writeFile(CONFIG_FILE, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  await ensureProjectFolders(next);
  return next;
}

export { CONFIG_FILE };
