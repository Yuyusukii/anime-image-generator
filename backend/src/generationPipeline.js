const DIRECT_MAX_AREA = 768 * 768;
const HIGH_RES_EDGE = 896;
const LOW_VRAM_MAX_EDGE = 1024;
const FALLBACK_UPSCALER = "Latent";
const COMPATIBLE_FALLBACK_UPSCALERS = ["Latent", "Lanczos"];
const DEFAULTS = {
  pipelineMode: "light",
  width: 1024,
  height: 1024,
  steps: 28,
  cfgScale: 7,
  sampler: "DPM++ 2M Karras",
  scheduler: "Karras",
  clipSkip: 2,
  seed: -1,
  hiresScale: 2,
  denoisingStrength: 0.38,
  hiresSteps: 12,
  hiresUpscaler: "Latent",
  ultraTileSize: 512,
  ultraTileOverlap: 64
};

function clamp(value, min, max, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return Math.min(max, Math.max(min, numeric));
}

function roundToMultiple(value, multiple) {
  return Math.round(value / multiple) * multiple;
}

function sanitizeTargetDimensions(width, height, maxDimension) {
  let safeWidth = clamp(width, 512, 4096, DEFAULTS.width);
  let safeHeight = clamp(height, 512, 4096, DEFAULTS.height);
  const longestEdge = Math.max(safeWidth, safeHeight);

  if (longestEdge > maxDimension) {
    const scale = maxDimension / longestEdge;
    safeWidth *= scale;
    safeHeight *= scale;
  }

  return {
    width: roundToMultiple(clamp(safeWidth, 512, maxDimension, DEFAULTS.width), 64),
    height: roundToMultiple(clamp(safeHeight, 512, maxDimension, DEFAULTS.height), 64)
  };
}

function normalizeMode(value) {
  if (value === "normal" || value === "light" || value === "tiled") return value;
  return DEFAULTS.pipelineMode;
}

function baseSizeFor(targetWidth, targetHeight) {
  if (targetHeight > targetWidth * 1.15) return { width: 512, height: 768 };
  if (targetWidth > targetHeight * 1.15) return { width: 768, height: 512 };
  return { width: 512, height: 512 };
}

function shouldUseHiresFix(mode, targetWidth, targetHeight) {
  if (mode === "light" || mode === "tiled") return true;
  return targetWidth >= HIGH_RES_EDGE || targetHeight >= HIGH_RES_EDGE || targetWidth * targetHeight > DIRECT_MAX_AREA;
}

function scriptListContains(scripts, scriptName) {
  const names = [
    ...(Array.isArray(scripts?.txt2img) ? scripts.txt2img : []),
    ...(Array.isArray(scripts?.alwayson_scripts) ? scripts.alwayson_scripts : [])
  ];
  return names.find((name) => String(name).toLowerCase() === scriptName.toLowerCase());
}

function normalizeUpscalerName(value) {
  return String(value || "").trim().toLowerCase();
}

function resolveUpscaler(requested, availableUpscalers = []) {
  const names = Array.isArray(availableUpscalers)
    ? availableUpscalers
      .map((upscaler) => String(upscaler?.name || upscaler || "").trim())
      .filter(Boolean)
    : [];

  if (!names.length) {
    return {
      name: requested || FALLBACK_UPSCALER,
      warning: null
    };
  }

  const requestedName = String(requested || FALLBACK_UPSCALER).trim();
  const requestedMatch = names.find((name) => normalizeUpscalerName(name) === normalizeUpscalerName(requestedName));
  if (requestedMatch) {
    return {
      name: requestedMatch,
      warning: null
    };
  }

  const fallbackMatch = COMPATIBLE_FALLBACK_UPSCALERS
    .map((fallback) => names.find((name) => normalizeUpscalerName(name) === normalizeUpscalerName(fallback)))
    .find(Boolean);

  const fallback = fallbackMatch || names[0] || FALLBACK_UPSCALER;
  return {
    name: fallback,
    warning: `Upscaler "${requestedName}" nao existe no AUTOMATIC1111. Usando fallback "${fallback}".`
  };
}

export function detectTiledCapabilities(availableScripts = {}) {
  const tiledVaeName = scriptListContains(availableScripts, "Tiled VAE");
  const tiledDiffusionName = scriptListContains(availableScripts, "Tiled Diffusion");
  return {
    multiDiffusionInstalled: Boolean(tiledVaeName || tiledDiffusionName),
    tiledVae: Boolean(tiledVaeName),
    tiledDiffusion: Boolean(tiledDiffusionName),
    tiledVaeName: tiledVaeName || null,
    tiledDiffusionName: tiledDiffusionName || null
  };
}

function buildTiledScripts(availableScripts, generation, mode) {
  const tileSize = clamp(generation.ultraTileSize, 320, 1024, DEFAULTS.ultraTileSize);
  const overlap = clamp(generation.ultraTileOverlap, 32, 160, DEFAULTS.ultraTileOverlap);
  const alwaysonScripts = {};
  const enabled = [];
  const capabilities = detectTiledCapabilities(availableScripts);

  if ((mode === "light" || mode === "tiled") && capabilities.tiledVaeName) {
    alwaysonScripts[capabilities.tiledVaeName] = {
      args: [true, tileSize, overlap, false, true, true, false]
    };
    enabled.push(capabilities.tiledVaeName);
  }

  if (mode === "tiled" && capabilities.tiledDiffusionName) {
    alwaysonScripts[capabilities.tiledDiffusionName] = {
      args: [
        true,
        "MultiDiffusion",
        false,
        true,
        tileSize,
        tileSize,
        overlap,
        overlap,
        4,
        4,
        "None",
        1,
        false,
        10,
        1
      ]
    };
    enabled.push(capabilities.tiledDiffusionName);
  }

  return { alwaysonScripts, enabled, tileSize, overlap, capabilities };
}

export function buildGenerationPayload({ prompt, negativePrompt, generation = {}, config, checkpointTitle, availableScripts, availableUpscalers }) {
  const merged = {
    ...DEFAULTS,
    ...(config?.generation || {}),
    ...generation
  };
  const mode = normalizeMode(merged.pipelineMode);
  const maxDimension = LOW_VRAM_MAX_EDGE;
  const requestedWidth = clamp(merged.width, 512, 4096, DEFAULTS.width);
  const requestedHeight = clamp(merged.height, 512, 4096, DEFAULTS.height);
  const target = sanitizeTargetDimensions(requestedWidth, requestedHeight, maxDimension);
  const targetWidth = target.width;
  const targetHeight = target.height;
  const warnings = [];

  if (targetWidth !== requestedWidth || targetHeight !== requestedHeight) {
    warnings.push(`Resolucao ajustada para ${targetWidth}x${targetHeight} para reduzir risco de falta de VRAM.`);
  }

  const hiresFix = shouldUseHiresFix(mode, targetWidth, targetHeight);
  const base = hiresFix ? baseSizeFor(targetWidth, targetHeight) : { width: targetWidth, height: targetHeight };
  const steps = hiresFix
    ? Math.round(clamp(merged.steps, 20, 30, DEFAULTS.steps))
    : Math.round(clamp(merged.steps, 1, 50, DEFAULTS.steps));
  const cfgScale = hiresFix
    ? clamp(merged.cfgScale, 5, 7, DEFAULTS.cfgScale)
    : clamp(merged.cfgScale, 1, 14, DEFAULTS.cfgScale);
  const denoisingStrength = clamp(
    merged.denoisingStrength,
    0.3,
    0.5,
    mode === "tiled" ? 0.32 : DEFAULTS.denoisingStrength
  );
  const hiresScale = mode === "tiled"
    ? 1.5
    : clamp(merged.hiresScale, 1.5, 2, DEFAULTS.hiresScale);
  const hiresSteps = Math.round(clamp(
    merged.hiresSteps,
    8,
    16,
    mode === "tiled" ? 8 : Math.round(steps * 0.45)
  ));
  const clipSkip = Math.round(clamp(merged.clipSkip, 1, 12, DEFAULTS.clipSkip));
  const upscaler = resolveUpscaler(merged.hiresUpscaler || DEFAULTS.hiresUpscaler, availableUpscalers);
  if (upscaler.warning) warnings.push(upscaler.warning);

  const payload = {
    prompt,
    negative_prompt: negativePrompt || "",
    width: base.width,
    height: base.height,
    steps,
    cfg_scale: cfgScale,
    sampler_name: merged.sampler || DEFAULTS.sampler,
    scheduler: merged.scheduler || DEFAULTS.scheduler,
    seed: Number.isFinite(Number(merged.seed)) ? Number(merged.seed) : -1,
    batch_size: 1,
    n_iter: 1,
    save_images: false,
    override_settings: {
      sd_model_checkpoint: checkpointTitle,
      CLIP_stop_at_last_layers: clipSkip
    },
    override_settings_restore_afterwards: false
  };

  if (hiresFix) {
    Object.assign(payload, {
      enable_hr: true,
      hr_scale: hiresScale,
      hr_upscaler: upscaler.name,
      hr_second_pass_steps: hiresSteps,
      denoising_strength: denoisingStrength,
      hr_resize_x: targetWidth,
      hr_resize_y: targetHeight
    });
  }

  const tiled = {
    requested: mode === "tiled",
    enabled: [],
    vaeRequested: mode === "light" || mode === "tiled",
    vaeEnabled: false,
    diffusionRequested: mode === "tiled",
    diffusionEnabled: false,
    extensionInstalled: false,
    tileSize: null,
    overlap: null
  };

  if (mode === "light" || mode === "tiled") {
    const tiledScripts = buildTiledScripts(availableScripts, merged, mode);
    tiled.enabled = tiledScripts.enabled;
    tiled.tileSize = tiledScripts.tileSize;
    tiled.overlap = tiledScripts.overlap;
    tiled.extensionInstalled = tiledScripts.capabilities.multiDiffusionInstalled;
    tiled.vaeEnabled = tiledScripts.capabilities.tiledVae && tiled.enabled.includes(tiledScripts.capabilities.tiledVaeName);
    tiled.diffusionEnabled = tiledScripts.capabilities.tiledDiffusion && tiled.enabled.includes(tiledScripts.capabilities.tiledDiffusionName);

    if (tiledScripts.enabled.length) {
      payload.alwayson_scripts = tiledScripts.alwaysonScripts;
    }

    if (!tiled.vaeEnabled) {
      warnings.push("Tiled VAE nao foi encontrado no WebUI. O modo leve continua com Hi-Res Fix sem VAE em tiles.");
    }

    if (mode === "tiled" && !tiled.diffusionEnabled) {
      warnings.push("Modo Ultra Leve requer Tiled Diffusion da extensao MultiDiffusion. Usando Hi-Res Fix leve como fallback.");
    }
  }

  return {
    payload,
    pipeline: {
      mode,
      requested: {
        width: requestedWidth,
        height: requestedHeight
      },
      target: {
        width: targetWidth,
        height: targetHeight
      },
      base,
      hiresFix,
      hiresScale: hiresFix ? hiresScale : 1,
      denoisingStrength: hiresFix ? denoisingStrength : null,
      hiresSteps: hiresFix ? hiresSteps : 0,
      tiled,
      stages: hiresFix
        ? ["Gerando base...", "Refinando imagem...", "Finalizando..."]
        : ["Gerando imagem...", "Finalizando..."],
      warnings
    }
  };
}
