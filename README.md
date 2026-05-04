<div align="center">

# Anime Image Generator

**A polished local dashboard for anime image generation with AUTOMATIC1111, Pony Diffusion V6 XL, LoRAs, Hi-Res Fix, and low-VRAM generation modes.**

<p>
  <img alt="React" src="https://img.shields.io/badge/React-19-61DAFB?style=for-the-badge&logo=react&logoColor=111111" />
  <img alt="Vite" src="https://img.shields.io/badge/Vite-7-646CFF?style=for-the-badge&logo=vite&logoColor=ffffff" />
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20+-339933?style=for-the-badge&logo=node.js&logoColor=ffffff" />
  <img alt="Express" src="https://img.shields.io/badge/Express-API-111111?style=for-the-badge&logo=express&logoColor=ffffff" />
  <img alt="License" src="https://img.shields.io/badge/License-MIT-f5c542?style=for-the-badge" />
</p>

<p>
  <a href="#quick-start">Quick Start</a>
  |
  <a href="#required-local-files">Required Local Files</a>
  |
  <a href="#automatic1111-setup">AUTOMATIC1111 Setup</a>
  |
  <a href="#characters-and-loras">Characters And LoRAs</a>
  |
  <a href="#troubleshooting">Troubleshooting</a>
</p>

</div>

---

## Overview

Anime Image Generator is a local web app for generating anime-style images through the AUTOMATIC1111 Stable Diffusion WebUI API.

It is designed around a clean three-column workflow:

| Left panel | Center panel | Right panel |
| --- | --- | --- |
| Character and LoRA selection | Generated image and history | Prompt, negative prompt, and generation settings |

The app is local-first. It does not call a cloud image API and it does not include large model files in the repository.

> This repository contains the website and backend code only. You must provide AUTOMATIC1111, the Pony Diffusion checkpoint, and your LoRA files locally.

## Highlights

- Modern React/Vite dashboard with a polished dark UI
- Node.js/Express backend for AUTOMATIC1111 API integration
- Pony Diffusion V6 XL enforced as the default checkpoint
- Character cards with preview image, LoRA status, and weight slider
- Local LoRA detection, with no automatic LoRA downloads
- One active LoRA per generation
- Automatic prompt assembly with LoRA, trigger word, tags, quality terms, and user prompt
- Editable positive and negative prompts
- Character-specific generation presets
- Hi-Res Fix pipeline to avoid heavy direct high-resolution generation
- Optional Tiled VAE and Tiled Diffusion support for low-VRAM machines
- Automatic upscaler validation with safe fallbacks
- Local image history
- Clear UI messages for missing LoRAs, missing checkpoints, API errors, and long generations

## Required Local Files

These files are intentionally not included in the GitHub repository. Add them after cloning the project.

| Required item | Default path | Why it is missing |
| --- | --- | --- |
| Pony Diffusion V6 XL checkpoint | `models/Stable-diffusion/ponyDiffusionV6XL.safetensors` | Large model file |
| Frieren LoRA | `LoRas/frieren.safetensors` | Large character model file |
| Makima LoRA | `LoRas/makima.safetensors` | Large character model file |
| AUTOMATIC1111 WebUI | Installed outside this repository | External Stable Diffusion application |
| `.env` | `.env` | Local environment settings |
| Local app config | `config/app.config.json` | Machine-specific paths/settings |

If your model or LoRA files live somewhere else, update the paths in the app settings or in `config/app.config.json`.

## What Is Included

```text
anime-image-generator/
  backend/src/                 Express API and Stable Diffusion integration
  frontend/src/                React application
  frontend/public/             Static frontend assets
  config/app.config.example.json
  characters.json              Character, LoRA, trigger, tag, and preset definitions
  LoRas/                       Local LoRA folder placeholder, ignored by Git
  models/Stable-diffusion/     Local checkpoint folder placeholder, ignored by Git
  outputs/                     Generated images folder placeholder, ignored by Git
  data/                        Local history folder placeholder, ignored by Git
```

## Tech Stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19, Vite, Lucide React |
| Backend | Node.js, Express |
| Image engine | AUTOMATIC1111 Stable Diffusion WebUI API |
| Checkpoint target | Pony Diffusion V6 XL / SDXL-compatible checkpoints |
| Local storage | File-based outputs and history |

## Requirements

- Windows, Linux, or macOS
- Node.js 20 or newer
- npm
- Python 3.10.x for AUTOMATIC1111
- Git for installing AUTOMATIC1111
- AUTOMATIC1111 Stable Diffusion WebUI running locally with API enabled
- Pony Diffusion V6 XL checkpoint
- Character LoRA files for the characters you want to use

## Quick Start

### 1. Clone The Repository

```bash
git clone https://github.com/Yuyusukii/anime-image-generator.git
cd anime-image-generator
```

### 2. Install Dependencies

```bash
npm install
```

### 3. Create `.env`

```bash
cp .env.example .env
```

Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

Default environment:

```text
PORT=8787
```

### 4. Add Pony Diffusion V6 XL

Put the checkpoint here:

```text
models/Stable-diffusion/ponyDiffusionV6XL.safetensors
```

If you use a different folder, update the model path in the app settings panel or in `config/app.config.json`.

### 5. Add LoRA Files

Put character LoRAs here:

```text
LoRas/
```

Default character files:

```text
LoRas/frieren.safetensors
LoRas/makima.safetensors
```

The app does not download LoRAs automatically. Missing LoRAs are shown clearly in the UI and generation is blocked only for that character.

### 6. Start AUTOMATIC1111

AUTOMATIC1111 must be running with API enabled at:

```text
http://127.0.0.1:7860
```

See [AUTOMATIC1111 Setup](#automatic1111-setup) below for the recommended launch settings.

### 7. Start The App

```bash
npm run dev
```

Open:

```text
http://127.0.0.1:5173
```

## AUTOMATIC1111 Setup

This project needs AUTOMATIC1111 running separately. The backend sends generation requests to the local AUTOMATIC1111 API.

Recommended API URL:

```text
http://127.0.0.1:7860
```

Recommended `webui-user.bat` configuration:

```bat
set COMMANDLINE_ARGS=--api --lora-dir "C:\path\to\anime-image-generator\LoRas"
```

Then start AUTOMATIC1111:

```bat
webui-user.bat
```

After startup, confirm that the WebUI opens at:

```text
http://127.0.0.1:7860
```

The app checks the active checkpoint before every generation. If Pony Diffusion V6 XL is available but not active, the backend attempts to switch to:

```text
ponyDiffusionV6XL.safetensors
```

SDXL Base can exist on your machine, but this app does not select it automatically.

## Local Configuration

The app creates `config/app.config.json` automatically on first run. This file is ignored by Git because it can contain local machine paths.

You can also create it manually:

```bash
cp config/app.config.example.json config/app.config.json
```

Windows PowerShell:

```powershell
Copy-Item config/app.config.example.json config/app.config.json
```

Default settings:

```text
AUTOMATIC1111 API: http://127.0.0.1:7860
Backend API:       http://127.0.0.1:8787
Frontend:          http://127.0.0.1:5173
Checkpoint path:   models/Stable-diffusion/ponyDiffusionV6XL.safetensors
LoRA folder:       LoRas
Outputs folder:    outputs
```

## Characters And LoRAs

Characters are defined in `characters.json`.

Each character can define:

- Display name
- Preview image
- Expected LoRA filename
- Default LoRA weight
- Trigger word
- Automatic tags
- Negative prompt
- Recommended generation settings

Default characters:

| Character | Required LoRA file | Default weight | Trigger word |
| --- | --- | --- | --- |
| Frieren | `LoRas/frieren.safetensors` | `0.85` | `frieren` |
| Makima | `LoRas/makima.safetensors` | `0.9` | `makima` |

Final prompt format:

```text
<lora:lora_file_name_without_extension:weight>, trigger, character tags, quality tags, user prompt
```

Example:

```text
<lora:frieren:0.85>, frieren, white hair, elf ears, green eyes, masterpiece, best quality, high detail, forest background
```

## Generation Modes

The app avoids heavy direct high-resolution generation by default.

| Mode | Pipeline | Best for |
| --- | --- | --- |
| Normal | Standard generation settings | Fast tests or lower target resolution |
| Light | Base generation plus Hi-Res Fix | Recommended everyday mode |
| Ultra Light | Tiled Diffusion plus Tiled VAE when available | Low-VRAM GPUs |

Generation flow:

```text
Prompt + LoRA
    -> low-cost base generation
    -> Hi-Res Fix upscale/refinement
    -> output image
    -> local history
```

Ultra Light Mode requires the MultiDiffusion extension for AUTOMATIC1111. If the extension is missing, the UI disables Ultra Light Mode and shows a clear warning.

## Optional Tiled Generation

For low-VRAM systems, install the MultiDiffusion extension for AUTOMATIC1111:

```text
https://github.com/pkuliyi2015/multidiffusion-upscaler-for-automatic1111
```

Install it inside:

```text
stable-diffusion-webui/extensions/multidiffusion-upscaler-for-automatic1111
```

Restart AUTOMATIC1111 after installation.

After restarting, the app detects:

| Feature | Used by |
| --- | --- |
| Tiled VAE | Light Mode, when available |
| Tiled Diffusion | Ultra Light Mode only |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start backend and frontend together |
| `npm run server` | Start only the backend API |
| `npm run client` | Start only the Vite frontend |
| `npm run build` | Create a production frontend build |
| `npm run preview` | Preview the production build |

## First Generation Checklist

Before clicking Generate, confirm:

- AUTOMATIC1111 is open at `http://127.0.0.1:7860`
- AUTOMATIC1111 was started with `--api`
- Pony Diffusion V6 XL exists at the configured model path
- The selected character LoRA exists in `LoRas/`
- The backend is running at `http://127.0.0.1:8787`
- The frontend is open at `http://127.0.0.1:5173`

If generation fails, check the message shown in the UI and the backend terminal logs.

## Troubleshooting

| Problem | Fix |
| --- | --- |
| The site says the LoRA is missing | Put the required `.safetensors` file in `LoRas/` or update the LoRA folder path in the app settings. |
| The site cannot connect to Stable Diffusion | Start AUTOMATIC1111 with `--api` at `http://127.0.0.1:7860`. |
| Pony Diffusion is not found | Place `ponyDiffusionV6XL.safetensors` in `models/Stable-diffusion/` or update the configured model path. |
| Ultra Light Mode is disabled | Install the MultiDiffusion extension and restart AUTOMATIC1111. |
| Hi-Res Fix fails because of an upscaler | The backend validates available upscalers and falls back to a safe option such as `Latent`. |

## Screenshots

Screenshots are not committed yet. After generating images, you can add:

| Dashboard | Generation History |
| --- | --- |
| `docs/screenshots/dashboard.png` | `docs/screenshots/generation-history.png` |

## Files Ignored By Git

These paths are ignored intentionally so the repository stays small, safe, and easy to clone:

<details>
<summary>Ignored files and folders</summary>

```text
node_modules/
frontend/dist/
.env
.env.local
.env.*.local
config/app.config.json
LoRas/*
models/**/*.safetensors
models/**/*.ckpt
models/**/*.pt
models/**/*.pth
models/**/*.bin
models/**/*.onnx
outputs/*
data/*
logs/
*.log
```

</details>

## Credits

- AUTOMATIC1111 Stable Diffusion WebUI
- Pony Diffusion V6 XL
- MultiDiffusion Upscaler for AUTOMATIC1111
- React, Vite, Express, and Lucide

## License

MIT. See [LICENSE](LICENSE) for details.
