# cfactory — Image Processing Service

A full-stack image processing application with async job-based architecture. Users upload images via a drag-and-drop UI; the backend processes them asynchronously (resize → compress → convert to WebP) while the frontend polls for status with exponential backoff.

## Quick Start

```bash
# Development (manual)
cd api-cfactory && npm install && npm run dev    # Backend on :4000
cd cfactory && npm install && npm run dev        # Frontend on :3000

# Docker (single command)
docker compose up --build
```

Open [http://localhost:3000](http://localhost:3000).

## Architecture

```
┌─────────────────────┐         ┌──────────────────────────┐
│   Frontend (Next.js)│         │  Backend (Express)       │
│                     │         │                          │
│  Dropzone upload ───┼──POST──→│  /api/upload             │
│  → receives job_id  │←─200────│  → creates job (Map)     │
│                     │         │  → fires setTimeout(0)   │
│  useJobPolling ─────┼──GET───→│  → worker processes img  │
│  (exponential backoff│←─JSON──│  /api/jobs/:id/status    │
│   1s → 2s → 4s → 8s)│         │                          │
│                     │         │  /api/download/:id       │
│  Download link ─────┼──GET───→│  → streams WebP file     │
└─────────────────────┘         └──────────────────────────┘
```

### Job Lifecycle

```
pending → processing → completed
                  ↘ failed
```

1. **Upload** — POST `/api/upload` creates a job (in-memory Map), returns `{ job_id, status: "pending" }` immediately.
2. **Processing** — A `setTimeout(0)` callback (fire-and-forget) transitions the job to `processing`, runs Sharp, then transitions to `completed` or `failed`.
3. **Polling** — Frontend calls GET `/api/jobs/:jobId/status` with exponential backoff until a terminal state is reached.
4. **Download** — GET `/api/download/:jobId` streams the processed WebP file.

## Polling Strategy

The frontend uses **recursive `setTimeout` with exponential backoff** rather than `setInterval`:

| Attempt | Delay | Cumulative |
|---------|-------|------------|
| 0       | 1s    | 1s         |
| 1       | 2s    | 3s         |
| 2       | 4s    | 7s         |
| 3       | 8s    | 15s        |
| 4+      | 10s   | 25s+       |

**Why `setTimeout` over `setInterval`?** `setInterval` fires at a fixed cadence — you can't dynamically change the delay between ticks. A recursive `setTimeout` computes the next delay based on the attempt count, giving true exponential backoff with a 10s cap.

**Cleanup:** The hook uses a `cancelled` flag + `clearTimeout` in the effect cleanup. On unmount, the timer is cleared and the `cancelled` flag prevents any in-flight API callback from updating state.

**Duplicate prevention:** An `activeJobRef` tracks which `jobId` is currently being polled. Re-renders with the same `jobId` are no-ops.

## Docker Compose

From the `Projects/` root:

```bash
docker compose up --build
```

| Service  | Port | Description                     |
|----------|------|---------------------------------|
| backend  | 4000 | Express API + Sharp processing  |
| frontend | 3000 | Next.js (standalone output)     |

The frontend Dockerfile uses a multi-stage build: `builder` stage compiles Next.js with `NEXT_PUBLIC_API_URL` baked in, `runner` stage copies only the standalone output for a minimal ~80MB image.

**Health checks:** The backend exposes `GET /api/health` and the Compose config waits for it to be healthy before starting the frontend.

## API Endpoints

### Upload Image
```
POST /api/upload
Content-Type: multipart/form-data

Body: image (JPG/PNG/WebP, max 20MB)

Response: { "job_id": "uuid", "status": "pending" }
```

### Check Job Status
```
GET /api/jobs/:jobId/status

Pending/Processing: { "job_id": "...", "status": "pending"|"processing" }
Completed:          { "job_id": "...", "status": "completed", "download_url": "/api/download/:jobId" }
Failed:             { "job_id": "...", "status": "failed", "error": "reason" }
Not found:          404
```

### Download Processed Image
```
GET /api/download/:jobId

Returns: image/webp binary with Content-Disposition attachment
400 if job not completed, 404 if job not found
```

### Health Check
```
GET /api/health
Response: { "status": "ok", "uptime": 123.456 }
```

## Worker Resilience

The backend includes three layers of crash/failure protection:

1. **Process signal handlers** (SIGTERM, SIGINT) — gracefully closes all connections before exit, with a 10s forced-shutdown timeout.
2. **Sharp timeout** (30s) — prevents infinite hangs on corrupted or decompression-bomb images. Uses `Promise.race` between the Sharp pipeline and a timer.
3. **Input validation** — Sharp's `failOnError: true` and `limitInputPixels: 100M` reject invalid images early.
4. **Global error handlers** — `unhandledRejection` is logged; `uncaughtException` logs and exits with code 1 (so Docker/systemd can restart the container).

All error paths in the worker transition the job to `"failed"` with a clear error message, so the frontend always reaches a terminal state.

## Testing

```bash
# Backend (9 tests)
cd api-cfactory && npm test

# Frontend (9 tests)
cd cfactory && npm test
```

### Backend Tests (vitest + supertest)
- Upload: validates file types, returns job_id with pending status
- Status: returns correct state for valid/invalid jobs, eventually reaches terminal state
- Download: returns 404 for missing jobs, 400 for incomplete jobs
- Health check: returns uptime
- Error handling: unknown routes, missing files

### Frontend Tests (vitest + @testing-library/react)
- `useJobPolling`: null jobId → no-op, disabled → no-op
- Polling lifecycle: pending → processing → completed with correct backoff timing
- Error handling: API failures set error state, failed jobs stop polling
- Cleanup: timers cleared on unmount, no duplicate loops on re-render
- Backoff cap: delays never exceed 10 seconds

## Key Files

```
Projects/
├── api-cfactory/              # Backend
│   ├── src/
│   │   ├── controllers/       # Request handlers
│   │   │   ├── uploadController.js    # POST /api/upload (async fire-and-forget)
│   │   │   ├── jobController.js       # GET /api/jobs/:id/status
│   │   │   └── downloadController.js  # GET /api/download/:id
│   │   ├── services/
│   │   │   ├── jobService.js          # In-memory job store (singleton Map)
│   │   │   └── imageService.js        # Sharp processing pipeline
│   │   ├── middleware/
│   │   │   ├── uploadMiddleware.js    # Multer config (20MB limit, type filter)
│   │   │   └── errorHandler.js        # Express error middleware
│   │   ├── __tests__/
│   │   │   └── api.test.js            # Integration tests (9 tests)
│   │   ├── app.js                     # Express route definitions
│   │   └── index.js                   # Server entry + graceful shutdown
│   ├── Dockerfile
│   └── vitest.config.js
│
├── cfactory/                  # Frontend
│   ├── app/
│   │   ├── components/
│   │   │   └── dropzone.tsx           # Upload UI + FileItem with per-file polling
│   │   ├── page.tsx                   # Root page
│   │   └── providers.tsx             # React Query + ThemeProvider
│   ├── hooks/
│   │   ├── useJobPolling.ts           # Reusable polling hook (exponential backoff)
│   │   ├── useUploadImage.ts          # Upload mutation hook
│   │   ├── useDownloadImage.ts        # Download + browser trigger hook
│   │   └── __tests__/
│   │       └── useJobPolling.test.ts  # Hook unit tests (9 tests)
│   ├── services/
│   │   └── api.ts                     # Axios client + API types
│   ├── Dockerfile
│   ├── next.config.ts                 # Standalone output for Docker
│   └── vitest.config.ts
│
└── docker-compose.yml          # Full stack orchestration
```

## Architectural Decisions

1. **In-memory job store** — `Map` is sufficient for a demo/prototype. Production would use Redis or a database for persistence across restarts and horizontal scaling.

2. **`setTimeout(0)` fire-and-forget** — The upload handler responds immediately and processes in the background. This avoids keeping the HTTP connection open during Sharp processing. A production system would use a proper message queue (BullMQ, RabbitMQ) for reliability and retry.

3. **Recursive `setTimeout` polling** — Chosen over `setInterval` because it supports dynamic delays (exponential backoff). Over WebSockets or SSE for simplicity and broad browser support without additional infrastructure.

4. **`useJobPolling` as a standalone hook** — Each `FileItem` component owns its own polling lifecycle via React hooks. This is the idiomatic pattern since hooks can't be called in loops. The hook handles cleanup, deduplication, and backoff internally.

5. **Standalone Next.js output** — The `output: "standalone"` config produces a self-contained Node.js server in `.next/standalone`, reducing the Docker image from ~300MB to ~80MB.

6. **Multi-stage Docker build** — Separates build dependencies (devDeps, full node_modules) from the runtime image. Only the compiled output and `node_modules` production dependencies are copied to the runner stage.

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `4000` | Backend server port |
| `NEXT_PUBLIC_API_URL` | `http://localhost:4000` | Backend API URL (baked into frontend at build time) |
