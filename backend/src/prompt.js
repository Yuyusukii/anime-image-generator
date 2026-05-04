const QUALITY_TAGS = ["masterpiece", "best quality", "high detail"];

function clampWeight(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0.9;
  return Math.min(1.2, Math.max(0.1, numeric));
}

function formatWeight(value) {
  return clampWeight(value).toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
}

function normalizeTag(tag) {
  return String(tag || "").trim().replace(/\s+/g, " ").toLowerCase();
}

function splitPromptTags(prompt) {
  return String(prompt || "")
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean);
}

export function buildPositivePrompt(character, weight, userPrompt) {
  const result = [`<lora:${character.loraName}:${formatWeight(weight)}>`];
  const seen = new Set();

  if (character.triggerWord) {
    const key = normalizeTag(character.triggerWord);
    seen.add(key);
    result.push(character.triggerWord);
  }

  for (const tag of character.tags) {
    const key = normalizeTag(tag);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
  }

  for (const tag of QUALITY_TAGS) {
    const key = normalizeTag(tag);
    if (!seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
  }

  for (const tag of splitPromptTags(userPrompt)) {
    const key = normalizeTag(tag);
    if (!seen.has(key) && !key.startsWith("<lora:")) {
      seen.add(key);
      result.push(tag);
    }
  }

  return result.join(", ");
}
