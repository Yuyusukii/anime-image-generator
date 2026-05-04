# Local Models

This directory is reserved for local Stable Diffusion model files.

Model files are intentionally ignored by Git because they are very large and may have separate licenses.

Expected checkpoint:

```text
models/Stable-diffusion/ponyDiffusionV6XL.safetensors
```

Character LoRAs are expected in:

```text
LoRas/
```

Initial character LoRA filenames:

```text
LoRas/frieren.safetensors
LoRas/makima.safetensors
```

The app does not download LoRAs automatically. Add them locally and update `characters.json` if you add more characters.
