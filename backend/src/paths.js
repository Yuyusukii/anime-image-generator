import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT_DIR = path.resolve(fileURLToPath(new URL("../../", import.meta.url)));

export function resolveFromRoot(value) {
  if (!value) return ROOT_DIR;
  return path.isAbsolute(value) ? path.normalize(value) : path.resolve(ROOT_DIR, value);
}

export function normalizeSlashes(value) {
  return String(value || "").replaceAll("\\", "/");
}

export function publicOutputUrl(fileName) {
  return `/outputs/${encodeURIComponent(fileName)}`;
}
