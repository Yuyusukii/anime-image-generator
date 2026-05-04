import fs from "node:fs/promises";
import path from "node:path";
import { resolveFromRoot } from "./paths.js";

export const LORA_MISSING_MESSAGE = "LoRA não encontrada na pasta configurada.";

export function loraPathFor(character, config) {
  return path.join(resolveFromRoot(config.loraDirectory), character.fileName);
}

export async function getLoraStatus(character, config) {
  const filePath = loraPathFor(character, config);
  try {
    const stats = await fs.stat(filePath);
    if (stats.isFile() && stats.size > 0) {
      return {
        status: "ready",
        fileName: character.fileName,
        loraName: character.loraName,
        sizeBytes: stats.size,
        path: filePath
      };
    }
  } catch {
    // Missing files are reported below; no download is attempted.
  }

  return {
    status: "missing",
    fileName: character.fileName,
    loraName: character.loraName,
    message: LORA_MISSING_MESSAGE,
    path: filePath
  };
}
