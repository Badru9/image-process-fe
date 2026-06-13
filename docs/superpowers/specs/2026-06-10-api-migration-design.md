# API Migration Design: Remove Next.js API Routes, Use Backend Directly

## Context

The cfactory frontend currently has 3 Next.js API routes (`app/api/`) that duplicate logic already available in the Express backend (`api-cfactory`). This creates maintenance overhead and inconsistent behavior. The goal is to remove these routes and have the frontend call the backend directly via a new `services/` layer.

## Current State

### Frontend API Routes (to be deleted)
- `app/api/upload/route.ts` — accepts FormData, processes image with sharp, stores in-memory
- `app/api/job/[jobId]/route.ts` — returns job status from in-memory Map
- `app/api/download/[jobId]/route.ts` — streams processed file from disk

### Backend Endpoints (api-cfactory, port 4000)
| Method | Path | Purpose |
|--------|------|---------|
| `POST` | `/api/upload` | Upload image, returns `{ jobId }` |
| `GET` | `/api/job/:jobId` | Check job status |
| `GET` | `/api/download/:jobId` | Download processed WebP |

### Frontend Consumer
- `app/components/dropzone.tsx` — uses `fetch("/api/upload")`, `fetch("/api/job/${jobId}")`

## Architecture Change

```
Before:
  dropzone.tsx → fetch('/api/upload') → Next.js route → sharp/uuid (local processing)
  dropzone.tsx → fetch('/api/job/{id}') → Next.js route → in-memory Map
  dropzone.tsx → fetch('/api/download/{id}') → Next.js route → read file

After:
  dropzone.tsx → services/api.ts → fetch('http://localhost:4000/api/upload') → Express backend
  dropzone.tsx → services/api.ts → fetch('http://localhost:4000/api/job/{id}') → Express backend
  dropzone.tsx → services/api.ts → fetch('http://localhost:4000/api/download/{id}') → Express backend
```

## Design: `services/api.ts`

Single file with 3 exported functions:

```typescript
const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000';

export async function uploadImage(file: File): Promise<{ jobId: string }> {
  const formData = new FormData();
  formData.append('image', file);

  const res = await fetch(`${API_BASE}/api/upload`, {
    method: 'POST',
    body: formData,
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Upload failed');
  }

  return res.json();
}

export async function getJobStatus(jobId: string): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/api/job/${jobId}`);

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Failed to get job status');
  }

  return res.json();
}

export async function downloadImage(jobId: string): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/download/${jobId}`);

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || 'Download failed');
  }

  return res.blob();
}

export interface JobStatus {
  id: string;
  status: string;
  progress: number;
  error?: string;
  downloadUrl?: string;
  createdAt: string;
  completedAt?: string;
  failedAt?: string;
}
```

### Design Decisions

1. **Flat functions, not class** — only 3 endpoints, no need for OOP structure
2. **`NEXT_PUBLIC_API_URL` env var** — required for runtime flexibility; backend URL not hardcoded
3. **`throw` on non-OK** — existing error handling in `dropzone.tsx` already wraps calls in try/catch
4. **`res.blob()` for download** — returns binary data the caller can use to create object URLs

## Files to Create

| File | Purpose |
|------|---------|
| `services/api.ts` | API service functions |
| `env.example` | Document required env vars |

## Files to Modify

| File | Change |
|------|--------|
| `app/components/dropzone.tsx` | Import from `services/api`, replace inline fetch calls |
| `package.json` | Remove `sharp`, `uuid` from dependencies |

## Files to Delete

| File | Reason |
|------|--------|
| `app/api/upload/route.ts` | Replaced by backend endpoint |
| `app/api/job/[jobId]/route.ts` | Replaced by backend endpoint |
| `app/api/download/[jobId]/route.ts` | Replaced by backend endpoint |

## Error Handling

- Service functions parse the backend error response and throw `Error` with the message
- `dropzone.tsx` already uses try/catch — no changes needed to error handling logic
- Network errors (backend down) will throw naturally from `fetch`

## env.example

```
# Backend API URL
NEXT_PUBLIC_API_URL=http://localhost:4000
```

## Testing

After migration:
1. Start backend: `cd api-cfactory && npm run dev`
2. Start frontend: `cd cfactory && npm run dev`
3. Upload an image — should return jobId
4. Check job status — should poll until completed
5. Download processed image — should return WebP file

## Scope

- Only the 3 API endpoints and their consumer (`dropzone.tsx`)
- No changes to backend
- No authentication (backend has none)
- No new dependencies
