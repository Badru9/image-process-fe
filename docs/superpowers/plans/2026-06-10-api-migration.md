# API Migration Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Remove Next.js API routes and call the Express backend directly via a new `services/api.ts` layer.

**Architecture:** Frontend drops 3 API route handlers and calls `api-cfactory` backend (port 4000) via service functions. A new `services/api.ts` file encapsulates all HTTP calls. `NEXT_PUBLIC_API_URL` env var controls the backend URL.

**Tech Stack:** Next.js 16, React 19, TypeScript, HeroUI

---

## File Structure

| File                                | Action | Responsibility                                       |
| ----------------------------------- | ------ | ---------------------------------------------------- |
| `services/api.ts`                   | Create | API service functions (upload, job status, download) |
| `env.example`                       | Create | Document `NEXT_PUBLIC_API_URL`                       |
| `app/components/dropzone.tsx`       | Modify | Replace inline `fetch` with service imports          |
| `package.json`                      | Modify | Remove `sharp`, `uuid`                               |
| `app/api/upload/route.ts`           | Delete | Replaced by backend                                  |
| `app/api/job/[jobId]/route.ts`      | Delete | Replaced by backend                                  |
| `app/api/download/[jobId]/route.ts` | Delete | Replaced by backend                                  |

---

### Task 1: Create `services/api.ts`

**Files:**

- Create: `services/api.ts`

- [ ] **Step 1: Create the services directory and api.ts file**

```typescript
const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000";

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

export async function uploadImage(file: File): Promise<{ jobId: string }> {
  const formData = new FormData();
  formData.append("image", file);

  const res = await fetch(`${API_BASE}/api/upload`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Upload failed");
  }

  return res.json();
}

export async function getJobStatus(jobId: string): Promise<JobStatus> {
  const res = await fetch(`${API_BASE}/api/job/${jobId}`);

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Failed to get job status");
  }

  return res.json();
}

export async function downloadImage(jobId: string): Promise<Blob> {
  const res = await fetch(`${API_BASE}/api/download/${jobId}`);

  if (!res.ok) {
    const error = await res.json();
    throw new Error(error.error || "Download failed");
  }

  return res.blob();
}
```

- [ ] **Step 2: Commit**

```bash
git add services/api.ts
git commit -m "feat: add api service layer for backend communication"
```

---

### Task 2: Create `env.example`

**Files:**

- Create: `env.example`

- [ ] **Step 1: Create env.example**

```
# Backend API URL
NEXT_PUBLIC_API_URL=http://localhost:4000
```

- [ ] **Step 2: Commit**

```bash
git add env.example
git commit -m "docs: add env.example with NEXT_PUBLIC_API_URL"
```

---

### Task 3: Update `dropzone.tsx` to use service functions

**Files:**

- Modify: `app/components/dropzone.tsx`

- [ ] **Step 1: Replace inline fetch calls with service imports**

Add import at top:

```typescript
import { uploadImage, getJobStatus } from "@/services/api";
```

Replace `pollJobStatus` function body — change:

```typescript
const response = await fetch(`/api/job/${jobId}`);
if (!response.ok) {
  throw new Error("Failed to fetch job status");
}

const data = await response.json();
```

to:

```typescript
const data = await getJobStatus(jobId);
```

Replace upload fetch block — change:

```typescript
const formData = new FormData();
formData.append("image", file);

const response = await fetch("/api/upload", {
  method: "POST",
  body: formData,
});

if (!response.ok) {
  throw new Error("Upload failed");
}

const data = await response.json();
const jobId = data.jobId;
```

to:

```typescript
const data = await uploadImage(file);
const jobId = data.jobId;
```

- [ ] **Step 2: Verify no remaining references to `/api/` routes**

Run: `grep -r "/api/upload\|/api/job\|/api/download" app/`
Expected: No matches

- [ ] **Step 3: Commit**

```bash
git add app/components/dropzone.tsx
git commit -m "refactor: use api service instead of direct fetch calls"
```

---

### Task 4: Remove Next.js API routes

**Files:**

- Delete: `app/api/upload/route.ts`
- Delete: `app/api/job/[jobId]/route.ts`
- Delete: `app/api/download/[jobId]/route.ts`

- [ ] **Step 1: Delete all 3 route files**

```bash
rm app/api/upload/route.ts
rm app/api/job/[jobId]/route.ts
rm app/api/download/[jobId]/route.ts
```

- [ ] **Step 2: Verify no remaining references to the routes**

Run: `grep -r "app/api" app/ --include="*.ts" --include="*.tsx" | grep -v ".next"`
Expected: No matches

- [ ] **Step 3: Commit**

```bash
git add -A
git commit -m "chore: remove unused Next.js API routes"
```

---

### Task 5: Clean up `package.json` dependencies

**Files:**

- Modify: `package.json`

- [ ] **Step 1: Remove sharp and uuid from dependencies**

Remove these lines from `package.json`:

```json
"sharp": "^0.34.5",
"uuid": "^14.0.0",
```

Also remove from `ignoreScripts` and `trustedDependencies`:

```json
"ignoreScripts": ["unrs-resolver"],
"trustedDependencies": ["unrs-resolver"]
```

- [ ] **Step 2: Run `npm install` to update lockfile**

Run: `npm install`
Expected: `node_modules` and `package-lock.json` updated, no errors

- [ ] **Step 3: Verify build still works**

Run: `npm run build`
Expected: Build succeeds with no errors

- [ ] **Step 4: Commit**

```bash
git add package.json package-lock.json
git commit -m "chore: remove sharp and uuid dependencies (handled by backend)"
```
