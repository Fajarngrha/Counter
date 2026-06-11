# IoT Production Counter Dashboard

Dashboard pemantauan produksi real-time per shift kerja, sesuai PRD IoT Production Counter.

## Fitur

- Counter real-time per shift (Shift 1: 07–16, Shift 2: 16–23, Shift 3: 23–07 WIB)
- Auto-save & reset otomatis saat pergantian shift
- Recovery setelah mati listrik (counter tersimpan di database)
- Indikator koneksi IoT (Online/Offline)
- Target produksi, proyeksi, dan alert keterlambatan
- Halaman riwayat dengan filter & export CSV
- Login untuk keamanan dashboard
- Endpoint IoT untuk sensor counter

## Menjalankan

```bash
npm install
npm run dev
```

Buka [http://localhost:3000](http://localhost:3000)

**Login default:** `admin` / `admin123`

## Endpoint IoT

```bash
POST /api/iot/pulse
Content-Type: application/json

{ "count": 1 }
```

Opsional: set header `X-IoT-Token` jika `IOT_API_TOKEN` dikonfigurasi di `.env`.

## Konfigurasi

Salin `.env.example` ke `.env` dan sesuaikan:

- `ADMIN_USERNAME` / `ADMIN_PASSWORD` — kredensial login
- `JWT_SECRET` — secret token sesi
- `IOT_API_TOKEN` — token opsional untuk endpoint sensor

## Teknologi

- Next.js 16 (App Router)
- SQLite (better-sqlite3)
- Tailwind CSS
- JWT authentication
