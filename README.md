# Proyek Telematika

Monorepo containing three main components:

- `client` — React + Vite + TypeScript frontend
- `server` — Node (TypeScript) backend with Prisma
- `ml-service` — Python-based ML inference utilities and model weights

This README provides quick setup and run instructions for local development.

**Requirements**

- Node.js (16+ recommended)
- npm / yarn / pnpm
- Python 3.8+
- Git

**Repository layout**

- `client/` — frontend app (Vite, TypeScript)
- `server/` — API server (Express/Koa style, TypeScript), Prisma migrations in `prisma/`
- `ml-service/` — ML scripts and model weights (several `.pt` files present)

Getting started (Windows PowerShell)

1) Clone repo

```powershell
git clone <repo-url> Proyek-Telematika
cd "D:\Proyek Telematika"
```

2) Install dependencies

```powershell
cd server
npm install

cd ../client
npm install

cd ../ml-service
# create & activate a virtual env (optional but recommended)
python -m venv .venv
.\.venv\Scripts\Activate.ps1
# install python dependencies as required by ml scripts
pip install -r requirements.txt  # create this file if needed
```

3) Environment variables

- `server`: create a `.env` file in `server/` with at least:

```
DATABASE_URL="file:./dev.db"   # or your Postgres connection
PORT=3000
# other keys (JWT secret, etc.)
```

- `client`: create `.env` or `.env.local` in `client/` with:

```
VITE_API_URL=http://localhost:3000
VITE_WS_URL=ws://localhost:3001
```

- `ml-service`: if needed, set model path or server port in `.env`

4) Database (Prisma)

Run migrations locally (from `server/`):

```powershell
cd server
npx prisma generate
npx prisma migrate dev
```

Or, to apply existing migrations in production-like environments:

```powershell
npx prisma migrate deploy
```

5) Run services

Start server (development):

```powershell
cd server
npm run dev
```

Start client (frontend):

```powershell
cd client
npm run dev
```

Start ML service (if using the included scripts):

```powershell
cd ml-service
python api.py
```

Notes

- The `ml-service` folder already contains several model weight files (`*.pt`). These are large files — they are included in the repository currently. If you move or replace them, update any paths in the ML scripts.
- Static uploads and generated assets are ignored in `.gitignore` (see `server/public/uploads/`).
- If you use Docker or containers, you may want to add Docker config and update dev commands.

Contributing

- Please open issues or PRs for features/bugs.
- Follow branch/migration practices for `prisma/` migrations.

License

This project does not include an explicit license. Add a `LICENSE` file if you intend to open-source it.

---

File created: [README.md](README.md)

**Project Summary**

Proyek Telematika is an integrated system for workplace monitoring and attendance management. It combines:

- A responsive web-based frontend (`client`) for camera management, live monitoring, attendance views, and administrative pages.
- A TypeScript backend (`server`) exposing REST APIs and WebSocket/RTSP integration for camera streams, handling database operations via Prisma, and storing evidence uploads.
- An `ml-service` providing machine-learning models and scripts (PyTorch `.pt` weights) used for tasks such as detection, verification, and automated attendance checks.

The system is designed to run locally for development or be deployed with standard Node.js and Python hosting. Data flows typically start from camera streams (RTSP), pass through the ML service for analysis, then the server records attendance and evidence while the frontend presents dashboards and controls.

---
