# API Migration Design: Next.js to ExpressJS

## Overview
This document describes the migration of Next.js API routes in `@app\api\` to an ExpressJS backend in the `api-cfactory` project. The migration follows a refactored with services approach to ensure maintainability, testability, and separation of concerns.

## Current State
The cfactory project currently has three Next.js API routes:
1. `GET /api/download/[jobId]` - Handles file downloads for completed jobs
2. `GET /api/job/[jobId]` - Returns job status and progress
3. `POST /api/upload` - Handles image uploads and initiates processing

Each route uses:
- Next.js server handlers with `NextResponse`
- An in-memory job store (`Map<string, any>`)
- Sharp for image processing
- UUID for job ID generation
- File system operations for uploads

## Target State
The ExpressJS project (`api-cfactory`) will expose the same API endpoints with identical functionality but improved structure:
- Separation of concerns using service layers
- Improved testability and maintainability
- Same API contract preserved for backward compatibility

## Architecture

### High-Level Structure
```
src/
├── controllers/          # Express route handlers (thin layer)
│   ├── downloadController.ts
│   ├── jobController.ts
│   └── uploadController.ts
├── services/             # Business logic layer
│   ├── jobService.ts
│   └── imageService.ts
├── utils/                # Shared utilities
│   └── fileUtils.ts
├── types/                # TypeScript interfaces
│   └── job.types.ts
├── middleware/           # Custom Express middleware
│   └── errorHandler.ts
├── app.ts                # Express app setup
└── server.ts             # Server entry point
```

### Components

#### 1. Controllers (Presentation Layer)
- Handle HTTP requests and responses
- Extract parameters from request (params, query, body)
- Call appropriate service methods
- Format responses using Express `res.json()` or `res.send()`
- Minimal business logic - delegate to services

#### 2. Services (Business Logic Layer)
- **JobService**: Manages job lifecycle (creation, status updates, retrieval)
  - Encapsulates the in-memory job store (`Map`)
  - Provides methods: createJob, getJob, updateJobStatus, etc.
  - Handles job progress tracking and completion/failure states
- **ImageService**: Handles image processing operations
  - Wraps Sharp functionality for resizing, compression, format conversion
  - Manages file system operations for saving processed images
  - Provides clean interface: processImage(jobId, fileBuffer) => Promise<void>

#### 3. Utilities (Shared Helpers)
- File system helper functions (ensuring directories exist, path resolution)
- Error handling utilities
- Validation helpers

#### 4. Types (TypeScript Interfaces)
- Define Job interface with all properties (id, status, progress, etc.)
- Ensure type safety across layers

#### 5. Middleware
- Centralized error handling middleware
- Request logging (optional)
- CORS configuration (already in deps)

## Data Flow

### Upload Flow
1. Client POSTs to `/api/upload` with form data
2. UploadController validates request and extracts file
3. UploadController calls JobService.createJob() to initialize job
4. UploadController calls ImageService.processImage() with jobId and file buffer
5. ImageService processes image with Sharp and saves to `/public/uploads/{jobId}.webp`
6. ImageService calls JobService.updateJobCompletion() on success/failure
7. UploadController returns jobId to client

### Job Status Flow
1. Client GETs `/api/job/:jobId`
2. JobController extracts jobId from params
3. JobController calls JobService.getJob(jobId)
4. JobController returns job object or 404 if not found

### Download Flow
1. Client GETs `/api/download/:jobId`
2. DownloadController extracts jobId from params
3. DownloadController calls JobService.getJob(jobId)
4. DownloadController validates job status is 'completed'
5. DownloadController reads file from `/public/uploads/{jobId}.webp`
6. DownloadController sets appropriate headers and streams file
7. DownloadController returns file response or error

## Error Handling
- Centralized error handling middleware catches async errors
- Services throw specific errors that controllers catch and convert to HTTP responses
- Validation errors return 400 Bad Request
- Not found errors return 404 Not Found
- Internal errors return 500 Internal Server Error
- All errors include descriptive messages in JSON format

## Testing Approach
- Unit tests for services (JobService, ImageService) with mocked dependencies
- Integration tests for controllers using SuperTest
- Mock file system for image processing tests
- Test both success and error scenarios

## File Structure Details

### src/types/job.types.ts
```typescript
export interface Job {
  id: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  error?: string;
  fileName: string;
  fileType: string;
  fileSize: number;
  createdAt: Date;
  completedAt?: Date;
  failedAt?: Date;
  downloadUrl?: string;
  processedFilePath?: string;
}
```

### src/services/jobService.ts
```typescript
class JobService {
  private jobs: Map<string, Job>;
  
  constructor() {
    this.jobs = new Map();
  }
  
  createJob(file: File): Job { /* ... */ }
  getJob(id: string): Job | undefined { /* ... */ }
  updateJobStatus(id: string, updates: Partial<Job>): void { /* ... */ }
  // ... other methods
}
```

### src/services/imageService.ts
```typescript
class ImageService {
  private uploadsDir: string;
  
  constructor() {
    this.uploadsDir = resolve('./public/uploads');
    // Ensure directory exists
  }
  
  async processImage(jobId: string, fileBuffer: Buffer): Promise<void> { /* ... */ }
}
```

### src/controllers/uploadController.ts
```typescript
export const uploadHandler = async (req: Request, res: Response) => {
  try {
    // Extract and validate file
    // Create job via JobService
    // Process image via ImageService
    // Return jobId
  } catch (error) {
    // Handle errors
  }
};
```

## Migration Steps
1. Set up ExpressJS project structure in api-cfactory
2. Implement JobService and ImageService
3. Create controllers for each endpoint
4. Set up Express app with middleware and routes
5. Test each endpoint thoroughly
6. Verify backward compatibility with existing Next.js clients

## Open Questions
- Should we persist jobs to Redis/database instead of in-memory for production?
- Need to confirm file upload size limits and types match exactly
- Verify Sharp processing options (quality, dimensions) match current implementation

## Success Criteria
- All three API endpoints return identical responses to Next.js versions
- Error handling matches existing behavior
- File upload/download functionality works identically
- Code is well-structured, testable, and maintainable
- TypeScript types are used consistently throughout