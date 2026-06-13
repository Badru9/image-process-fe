# Technical Assessment — Task Checklist

> **Project:** Image Processing Web Application with Async Worker Architecture
> **Deadline:** 5 hari sejak dokumen diterima
> **Submission:** GitHub repository (public atau private dengan akses recruiter)

---

## 1. Interactive Frontend

- [ ] Form upload gambar (JPG, PNG, WebP, maks 20MB)
- [ ] Tampilkan `job_id` setelah upload berhasil
- [ ] Tampilkan status pemrosesan secara real-time (polling)
- [ ] Update UI secara berkala berdasarkan perubahan status job
- [ ] Tampilkan link download ketika job `completed`
- [ ] Tampilkan pesan error yang jelas dan informatif ketika job `failed`
- [ ] Gunakan framework frontend (React / Vue / Svelte, dll.) — vanilla JS boleh

---

## 2. Backend

- [ ] Endpoint: terima upload gambar dari frontend
- [ ] Langsung return `job_id` tanpa menunggu proses selesai (non-blocking)
- [ ] Delegasikan task ke background worker
- [ ] Endpoint: cek status job berdasarkan `job_id`
- [ ] Endpoint: download hasil gambar yang sudah diproses
- [ ] Gunakan **TypeScript dengan strict mode** (`"strict": true`)
- [ ] Gunakan framework JS backend (Hono / Express / Fastify / NestJS, dll.)

---

## 3. Background Worker

### Image Processing (urutan wajib diikuti)

- [ ] Resize ke maksimal 1280px pada sisi terpanjang, pertahankan aspect ratio
- [ ] Kompres ke kualitas 80%
- [ ] Konversi ke format **WebP**

### Job Lifecycle

- [ ] Implementasi status: `pending` → `processing` → `completed` / `failed`
- [ ] Pilih mekanisme worker (BullMQ, database polling, atau lainnya)
- [ ] Pisahkan dengan jelas antara **server** (yang mendelegasikan) dan **worker** (yang mengeksekusi)

---

## 4. End-to-End Flow

- [ ] User upload gambar besar → sistem langsung merespons dengan `job_id`
- [ ] Worker memproses gambar di background
- [ ] Frontend menerima notifikasi / update ketika hasil siap didownload
- [ ] Demonstrasi pemisahan tanggung jawab server ↔ worker

---

## 5. Bonus (Opsional)

- [ ] **Docker Compose** — jalankan seluruh stack dengan satu perintah
- [ ] **Graceful failure handling** — tangani crash atau kegagalan worker di tengah proses
- [ ] **Polling strategy efisien** — contoh: exponential backoff di frontend
- [ ] **Unit / integration tests** — untuk layer manapun
- [ ] **README yang jelas** — jelaskan keputusan arsitektur

---

## 6. README (Wajib)

- [ ] Instruksi setup / cara menjalankan project
- [ ] Daftar environment variables yang dibutuhkan
- [ ] Penjelasan singkat keputusan arsitektur yang dibuat

---

## Progress Tracker

| Area | Status |
|---|---|
| Frontend | 🔲 Belum dimulai |
| Backend API | 🔲 Belum dimulai |
| Background Worker | 🔲 Belum dimulai |
| Image Processing | 🔲 Belum dimulai |
| Docker Compose | 🔲 Belum dimulai |
| Tests | 🔲 Belum dimulai |
| README | 🔲 Belum dimulai |
