# Anime Image Generator

A local web interface for generating anime-style images with AUTOMATIC1111, Pony Diffusion V6 XL, SDXL-compatible LoRAs, Hi-Res Fix, and optional tiled generation for low-VRAM machines.

This project is designed to run locally. It does not include checkpoints, LoRAs, generated images, or other large Stable Diffusion assets in the repository.

## Features

- Modern three-panel image generation dashboard
- React/Vite frontend with a polished dark UI
- Node.js/Express backend for AUTOMATIC1111 API integration
- Pony Diffusion V6 XL enforced as the default checkpoint
- Local character library powered by `characters.json`
- One active LoRA per generation
- Automatic prompt assembly with trigger words, character tags, and quality tags
- Editable positive and negative prompts
- Low-VRAM generation pipeline with base generation plus Hi-Res Fix
- Optional Tiled VAE and Tiled Diffusion support through the MultiDiffusion extension
- Local generation history
- Automatic validation of available upscalers from AUTOMATIC1111
- Clear status messages for missing LoRAs, missing checkpoints, API errors, and long generations

## Technologies Used

- React 19
- Vite
- Node.js
- Express
- Lucide React
- AUTOMATIC1111 Stable Diffusion WebUI API
- Pony Diffusion V6 XL / SDXL-compatible checkpoints

## Project Structure

```text
anime-image-generator/
  backend/src/                 Express API and Stable Diffusion integration
  frontend/src/                React application
  frontend/public/             Static frontend assets
  config/app.config.example.json
  characters.json              Character, LoRA, trigger, tag, and preset definitions
  LoRas/                       Local LoRA folder, ignored by Git
  models/Stable-diffusion/     Local checkpoint folder, ignored by Git
  outputs/                     Generated images, ignored by Git
  data/                        Local history data, ignored by Git
```

## Requirements

- Node.js 20 or newer
- npm
- AUTOMATIC1111 Stable Diffusion WebUI running locally with `--api`
- Pony Diffusion V6 XL checkpoint file:

```text
models/Stable-diffusion/ponyDiffusionV6XL.safetensors
```

- Character LoRA files in:

```text
LoRas/
```

The initial character library expects:

```text
LoRas/frieren.safetensors
LoRas/makima.safetensors
```

## Installation

```bash
npm install
```

Create your local environment file:

```bash
cp .env.example .env
```

On Windows PowerShell:

```powershell
Copy-Item .env.example .env
```

## Local Configuration

The app creates `config/app.config.json` automatically on first run. This file is ignored by Git because it contains local machine paths.

You can also start from the example:

```bash
cp config/app.config.example.json config/app.config.json
```

On Windows PowerShell:

```powershell
Copy-Item config/app.config.example.json config/app.config.json
```

Default API URL:

```text
http://127.0.0.1:7860
```

Default backend URL:

```text
http://127.0.0.1:8787
```

Default frontend URL:

```text
http://127.0.0.1:5173
```

## AUTOMATIC1111 Setup

Start AUTOMATIC1111 with API enabled. A typical `webui-user.bat` setup looks like:

```bat
set COMMANDLINE_ARGS=--api --lora-dir "C:\path\to\anime-image-generator\LoRas"
```

Place Pony Diffusion V6 XL in the Stable Diffusion model folder configured by this project, or update the model path in the app settings panel.

Recommended checkpoint filename:

```text
ponyDiffusionV6XL.safetensors
```

## Optional Tiled Generation

For low-VRAM systems, install the MultiDiffusion extension for AUTOMATIC1111:

```text
https://github.com/pkuliyi2015/multidiffusion-upscaler-for-automatic1111
```

After restarting AUTOMATIC1111, the app detects:

- Tiled VAE: used in Light Mode when available
- Tiled Diffusion: used only in Ultra Light Mode

## Running Locally

Start backend and frontend together:

```bash
npm run dev
```

Start only the backend:

```bash
npm run server
```

Start only the frontend:

```bash
npm run client
```

Create a production frontend build:

```bash
npm run build
```

## Environment Variables

Create `.env` from `.env.example`.

```text
PORT=8787
```

## Screenshots

Add screenshots here after cloning the project and generating your first images.

```text
docs/screenshots/dashboard.png
docs/screenshots/generation-history.png
```

## Notes About Large Files

The following files are intentionally ignored by Git:

- `node_modules/`
- `frontend/dist/`
- `.env`
- `config/app.config.json`
- `LoRas/*`
- `models/**/*.safetensors`
- `models/**/*.ckpt`
- `models/**/*.pt`
- `models/**/*.pth`
- `outputs/*`
- `data/*`
- `logs/`

This keeps the repository small, safe, and easy to clone.

## Credits

- AUTOMATIC1111 Stable Diffusion WebUI
- Pony Diffusion V6 XL
- MultiDiffusion Upscaler for AUTOMATIC1111
- React, Vite, Express, and Lucide

## License

MIT. See [LICENSE](LICENSE) for details.
