# Voice2Store — Windows + VS Code local setup

All commands are for the **VS Code integrated terminal (PowerShell)** on Windows 10/11.

## 1. Install once

| Tool | Version | Check |
|---|---|---|
| Python | 3.11.x (python.org installer, tick "Add to PATH") | `py -3.11 --version` |
| Node.js | 20 LTS or newer (tested on 24) | `node --version` |
| Yarn classic | 1.22 | `npm install -g yarn` then `yarn --version` |
| MongoDB | Community Server 7.x (runs as a Windows service) **or** a free Atlas M0 cluster | `mongosh --eval "db.runCommand({ping:1})"` |
| Git | any | `git --version` |

If PowerShell blocks venv activation, run this once:
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`

## 2. Backend (terminal 1)

```powershell
cd backend
py -3.11 -m venv .venv
.\.venv\Scripts\Activate.ps1
python -m pip install --upgrade pip
pip install -r requirements-local.txt
copy .env.example .env
python -c "import secrets; print(secrets.token_hex(32))"
```

Open `backend\.env` and set:
- `JWT_SECRET` = the value you just printed. Always generate a new one; never reuse a secret from another environment.
- `MONGO_URL` = `mongodb://localhost:27017` (local), or your Atlas `mongodb+srv://…` string.
- `DB_NAME` = `voice2store`
- `CORS_ORIGINS` = `http://localhost:3000`
- AI: choose one of:
  - `AI_MODE="mock"` for a free rule-based demo, labelled "Demo mode" in the UI.
  - `AI_MODE="live"`, `AI_PROVIDER="gemini"` (or `openai` / `anthropic`), and that provider's key in `GEMINI_API_KEY` / `OPENAI_API_KEY` / `ANTHROPIC_API_KEY`.
- Images: `STORAGE_PROVIDER="local"` (files go to `backend\uploads\`, which is git-ignored), or `cloudinary` with the three `CLOUDINARY_*` values.

Start the API:

```powershell
uvicorn server:app --reload --port 8001
```

Check it at http://localhost:8001/api/health. You should see `{"status":"ok","ai_mode":"mock|live","storage":true}`.

**Database setup:** there are no migrations to run. On startup the backend creates every collection index (`lib/db.py → ensure_indexes`), and collections appear on first write. There is no seed script: register an account in the app to start.

## 3. Frontend (terminal 2)

```powershell
cd frontend
yarn install
yarn dev
```

Open http://localhost:3000. Vite proxies `/api` to `http://localhost:8001`, and the frontend has no `.env`.


## 4. Tests and checks

The backend tests call the running API. Keep terminal 1 running, then in terminal 3:

```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python -m pytest tests/test_voice2store.py
```

- 25 tests. They spend no AI credits and use the same `MONGO_URL` / `DB_NAME` as `.env`.
- To keep test users out of your dev data, point both server and tests at a throwaway database. Run `$env:DB_NAME="voice2store_test"` in both terminals before starting them.
- To target another server: `$env:BACKEND_URL="http://localhost:8001"`.

Frontend:

```powershell
cd frontend
yarn typecheck     # TypeScript (tsc -b)
yarn build         # production build into frontend\dist
yarn lint          # optional (oxlint)
```

## 5. Configuration reference

| Variable | Required | Values / notes |
|---|---|---|
| `MONGO_URL` | yes | MongoDB connection string |
| `DB_NAME` | yes | database name |
| `CORS_ORIGINS` | yes | comma-separated allowed origins |
| `JWT_SECRET` | yes | long random string; generate fresh per environment |
| `AI_MODE` | no (`live`) | `live` or `mock` |
| `AI_PROVIDER` | optional | Choose `openai`, `gemini` or `anthropic` |
| `AI_MODEL` | no | overrides the defaults (`gpt-4o-mini`, `gemini-2.0-flash`, `claude-sonnet-4-5`). Model names change, so check the provider's docs |
| `OPENAI_API_KEY` / `GEMINI_API_KEY` / `ANTHROPIC_API_KEY` | for live AI | only the selected provider's key is read |
| `LOCAL_UPLOAD_DIR` | no | default `backend/uploads` |
| `CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | for cloudinary | backend only, never sent to the browser |

**AI behaviour:** if the selected provider has no key, returns an error, or sends invalid JSON (after one retry), the request is answered by the rule-based mock. The UI then shows "Demo mode · mock AI" with the reason. Mock output is never presented as real AI.

**Storage behaviour:**
- `local` images are served by the backend at `/api/files/<path>`.
- `cloudinary` images are stored as their `https://res.cloudinary.com/...` URL.
- Uploads accept only JPG, PNG or WebP up to 5 MB, and the file's first bytes are checked.
