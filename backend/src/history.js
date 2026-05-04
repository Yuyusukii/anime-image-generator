import fs from "node:fs/promises";
import path from "node:path";
import { ROOT_DIR } from "./paths.js";

const HISTORY_FILE = path.join(ROOT_DIR, "data", "history.json");
const HISTORY_LIMIT = 60;

export async function readHistory() {
  try {
    const raw = await fs.readFile(HISTORY_FILE, "utf8");
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

export async function appendHistory(entry) {
  await fs.mkdir(path.dirname(HISTORY_FILE), { recursive: true });
  const history = await readHistory();
  const next = [entry, ...history].slice(0, HISTORY_LIMIT);
  await fs.writeFile(HISTORY_FILE, `${JSON.stringify(next, null, 2)}\n`, "utf8");
  return next;
}
