# Arsitektur Sistem — IoT Production Counter

Dokumen ini menjelaskan arsitektur sistem dashboard produksi yang menerima **input total barang secara otomatis** dari perangkat **ESP32** melalui protokol **MQTT**.

---

## 1. Ringkasan

Sistem terdiri dari empat lapisan utama:

| Lapisan | Komponen | Peran |
|---|---|---|
| **Edge (Hardware)** | ESP32 + sensor counter | Mendeteksi barang lewat, mengirim pulse via MQTT |
| **Messaging** | MQTT Broker (Mosquitto / EMQX) | Menyalurkan pesan pub/sub antara ESP32 dan server |
| **Backend** | MQTT Bridge + Next.js API | Menerima pesan MQTT, mengakumulasi counter, menyimpan ke DB |
| **Frontend** | Dashboard Web (Next.js) | Menampilkan total barang real-time per shift |

**Prinsip utama:** ESP32 tidak menulis langsung ke database. ESP32 hanya **mempublish event** (`+1 barang`). Server yang bertanggung jawab mengakumulasi angka, menangani reset shift, dan menyimpan histori.

---

## 2. Diagram Arsitektur

```mermaid
flowchart TB
    subgraph Edge["Lapisan Edge (Pabrik)"]
        SENSOR["Sensor Counter\n(IR / Proximity)"]
        ESP["ESP32\n(Firmware)"]
        BUF["Buffer Lokal\n(NVS / SPIFFS)"]
        SENSOR --> ESP
        ESP <--> BUF
    end

    subgraph Network["Jaringan"]
        WIFI["WiFi / LAN"]
    end

    subgraph Messaging["Lapisan Messaging"]
        BROKER["MQTT Broker\n(Mosquitto)"]
    end

    subgraph Server["Lapisan Server"]
        BRIDGE["MQTT Bridge Service\n(Node.js subscriber)"]
        API["Next.js API\n/api/production/*"]
        DB[("SQLite\nproduction.db")]
        BRIDGE --> API
        API --> DB
    end

    subgraph Client["Lapisan Klien"]
        WEB["Dashboard Web\n(Browser)"]
    end

    ESP -- "MQTT Publish\nproduction/counter/pulse" --> WIFI
    WIFI --> BROKER
    BROKER -- "MQTT Subscribe" --> BRIDGE
    WEB -- "HTTP Poll 1.5s\nGET /api/production/state" --> API
    WEB -- "Login JWT" --> API
```

---

## 3. Alur Data — Dari Sensor ke Dashboard

```mermaid
sequenceDiagram
    participant S as Sensor
    participant E as ESP32
    participant B as MQTT Broker
    participant M as MQTT Bridge
    participant A as Next.js API
    participant D as SQLite
    participant W as Dashboard Web

    S->>E: Barang terdeteksi (pulse)
    E->>E: Simpan ke buffer lokal (jika offline)
    E->>B: PUBLISH production/counter/pulse
    B->>M: Forward pesan ke subscriber
    M->>A: POST /api/iot/pulse { count: 1 }
    A->>D: incrementCounter() — total_barang += 1
    A->>D: Update last_signal_at (status Online)

    loop Setiap 1.5 detik
        W->>A: GET /api/production/state
        A->>D: Baca production_state
        A-->>W: { totalBarang, shift, iotOnline, ... }
    end
```

### Langkah detail

1. **Sensor** mendeteksi barang melewati jalur produksi → menghasilkan sinyal digital ke ESP32.
2. **ESP32** mempublish pesan MQTT setiap pulse (atau batch jika ada buffer tertunda).
3. **MQTT Broker** meneruskan pesan ke semua subscriber yang terdaftar.
4. **MQTT Bridge** (service terpisah) subscribe topik, lalu memanggil `incrementCounter()` di backend.
5. **Backend** menambah `total_barang` di tabel `production_state` dan mencatat `last_signal_at`.
6. **Dashboard** melakukan polling ke `/api/production/state` dan menampilkan angka terbaru.

---

## 4. Protokol MQTT

### 4.1 Konfigurasi Broker

| Parameter | Nilai contoh | Keterangan |
|---|---|---|
| Host | `mqtt.broker.local` atau IP VPS | Alamat broker MQTT |
| Port | `1883` (non-TLS) / `8883` (TLS) | Gunakan TLS di produksi |
| Protocol | MQTT v3.1.1 atau v5 | Kompatibel dengan ESP32 PubSubClient |

### 4.2 Topik MQTT

| Topik | Arah | QoS | Deskripsi |
|---|---|---|---|
| `production/counter/pulse` | ESP32 → Broker | 1 | Setiap barang terdeteksi (+1) |
| `production/counter/batch` | ESP32 → Broker | 1 | Kirim ulang buffer setelah reconnect |
| `production/counter/status` | ESP32 → Broker | 0 | Heartbeat / status perangkat (opsional) |
| `production/counter/ack` | Server → ESP32 | 0 | Konfirmasi diterima (opsional) |

### 4.3 Format Payload

**Pulse tunggal** — topik `production/counter/pulse`:

```json
{
  "device_id": "esp32-counter-01",
  "count": 1,
  "timestamp": 1718089200,
  "token": "your-iot-secret"
}
```

**Batch (setelah reconnect)** — topik `production/counter/batch`:

```json
{
  "device_id": "esp32-counter-01",
  "count": 15,
  "timestamp": 1718089200,
  "buffered": true,
  "token": "your-iot-secret"
}
```

| Field | Tipe | Wajib | Keterangan |
|---|---|---|---|
| `device_id` | string | Ya | Identitas unik perangkat ESP32 |
| `count` | integer | Ya | Jumlah barang (default: 1) |
| `timestamp` | integer | Tidak | Unix epoch detik dari ESP32 |
| `buffered` | boolean | Tidak | `true` jika data dari buffer offline |
| `token` | string | Ya (produksi) | Harus cocok dengan `IOT_API_TOKEN` di server |

---

## 5. Komponen Detail

### 5.1 ESP32 (Firmware)

Tanggung jawab perangkat keras:

```
┌─────────────────────────────────────┐
│              ESP32                  │
│                                     │
│  [Sensor GPIO] ──► Debounce         │
│                       │             │
│                       ▼             │
│              Hitung pulse lokal     │
│                       │             │
│           ┌───────────┴──────────┐  │
│           ▼                      ▼  │
│    WiFi connected?          Simpan  │
│           │                 ke NVS  │
│           ▼                 (buffer)│
│    MQTT Publish                   │
│    QoS 1, retain: false           │
└─────────────────────────────────────┘
```

**Fitur wajib firmware:**

- **Debounce** — cegah double-count dari bouncing sensor
- **Buffer lokal (NVS)** — simpan pulse saat WiFi/MQTT putus, kirim ulang saat online
- **Auto-reconnect** — WiFi dan MQTT client reconnect otomatis
- **Watchdog** — recovery jika firmware hang

**Library yang direkomendasikan (Arduino/ESP-IDF):**

- `WiFi.h` / `WiFiManager`
- `PubSubClient.h` atau `AsyncMqttClient`
- `Preferences.h` (NVS buffer)

### 5.2 MQTT Broker

Broker berjalan di server (VPS) atau perangkat gateway di jaringan pabrik.

**Opsi deployment:**

| Opsi | Kelebihan | Kekurangan |
|---|---|---|
| Mosquitto di VPS | Sederhana, satu titik pusat | Bergantung internet pabrik |
| Mosquitto lokal (Raspberry Pi) | Latensi rendah di LAN | Perlu sinkronisasi ke cloud |
| EMQX Cloud | Managed, skalabel | Biaya langganan |

### 5.3 MQTT Bridge Service

Service Node.js ringan yang berjalan sebagai **proses terpisah** di server (bukan di dalam Next.js).

```
mqtt-bridge/
├── index.ts          # Subscribe MQTT, panggil API
├── config.ts         # Broker URL, topik, token
└── package.json
```

**Alur bridge:**

```typescript
// Pseudocode
mqttClient.on("message", async (topic, payload) => {
  const data = JSON.parse(payload);

  if (data.token !== process.env.IOT_API_TOKEN) return;

  await fetch("http://localhost:3000/api/iot/pulse", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-IoT-Token": data.token,
    },
    body: JSON.stringify({ count: data.count }),
  });
});
```

> **Catatan:** Endpoint `/api/iot/pulse` sudah tersedia di codebase. MQTT Bridge adalah komponen yang **belum diimplementasikan** dan perlu ditambahkan sebagai service terpisah.

### 5.4 Backend (Next.js API)

Endpoint yang relevan untuk integrasi MQTT:

| Endpoint | Method | Auth | Fungsi |
|---|---|---|---|
| `/api/iot/pulse` | POST | `X-IoT-Token` (opsional) | Terima pulse dari MQTT Bridge |
| `/api/production/state` | GET | JWT session | Baca state counter untuk dashboard |
| `/api/production/increment` | POST | JWT session | Tambah manual (demo) |
| `/api/history` | GET | JWT session | Riwayat shift |

**Fungsi inti** — `incrementCounter()` di `src/lib/production.ts`:

1. Cek apakah sudah pergantian shift → auto-save & reset jika ya
2. Tambah `total_barang` di `production_state`
3. Update `last_signal_at` → dipakai indikator **Online/Offline** di dashboard

### 5.5 Database (SQLite)

```mermaid
erDiagram
    production_state {
        int id PK
        string shift_key
        int total_barang
        string last_signal_at
        string updated_at
    }

    production_logs {
        int id PK
        string tanggal
        string shift
        int total_barang
        int target_per_jam
        int target_per_shift
        string timestamp_saved
    }

    settings {
        int id PK
        int target_per_jam
    }

    users {
        int id PK
        string username
        string password_hash
    }

    production_state ||--o{ production_logs : "reset ke log saat akhir shift"
```

| Tabel | Peran dalam alur MQTT |
|---|---|
| `production_state` | Counter aktif shift berjalan — diupdate setiap pulse MQTT |
| `production_logs` | Histori per shift — diisi otomatis saat reset (07:00, 16:00, 23:00 WIB) |
| `settings` | Target produksi per jam (untuk histori) |

### 5.6 Dashboard Web

- Polling `GET /api/production/state` setiap **1.5 detik** (memenuhi PRD latensi 1–2 detik)
- Menampilkan `totalBarang` dari `production_state`
- **Status IoT Online** jika `last_signal_at` < 30 detik yang lalu
- Target produksi dikonfigurasi di **localStorage** browser (tidak dari MQTT)

---

## 6. Logika Shift & Reset Otomatis

```
WIB Time
07:00 ────────────── 16:00 ─────── 23:00 ─────── 07:00
  │    Shift 1 (9j)    │  Shift 2   │  Shift 3   │
  │                    │   (7j)     │   (8j)     │
  ▼                    ▼            ▼            ▼
RESET+SAVE          RESET+SAVE   RESET+SAVE    (loop)
```

Setiap pulse MQTT memicu `checkAndProcessShiftBoundary()`:

1. Jika `shift_key` berubah (melewati batas 07:00 / 16:00 / 23:00 WIB):
   - **Simpan** `total_barang` ke `production_logs`
   - **Reset** counter ke `0`
2. Jika belum pergantian shift:
   - **Tambah** `total_barang += count`

**Atribusi tanggal Shift 3:** tanggal log = tanggal saat shift **dimulai** (23:00), bukan tanggal saat berakhir (07:00).

---

## 7. Penanganan Kasus Khusus

### 7.1 Mati Listrik di Tengah Shift

```
ESP32 mati (12:00, Shift 1, counter = 850)
        │
        ▼
production_state di SQLite tetap = 850
        │
        ▼
ESP32 hidup kembali (13:00)
        │
        ▼
Pulse MQTT berikutnya → total_barang = 851, 852, ...
(tidak reset sebelum jam 16:00)
```

Counter server **tidak pernah reset** kecuali di batas shift. Data di `production_state` bersifat persisten.

### 7.2 Internet Terputus

```
ESP32 offline → pulse disimpan di NVS buffer
        │
        ▼
WiFi kembali → publish batch { count: N, buffered: true }
        │
        ▼
MQTT Bridge → POST /api/iot/pulse { count: N }
        │
        ▼
total_barang += N (sekali, tidak per-pulse)
```

### 7.3 Duplikasi Pesan (QoS 1)

MQTT QoS 1 bisa mengirim pesan duplikat. Mitigasi:

- ESP32 sertakan `message_id` unik di payload
- Server simpan `message_id` terakhir yang sudah diproses (deduplikasi)

---

## 8. Keamanan

| Aspek | Implementasi |
|---|---|
| MQTT | Username/password broker + TLS (port 8883) |
| Payload | Field `token` = `IOT_API_TOKEN` di `.env` |
| API IoT | Header `X-IoT-Token` divalidasi di `/api/iot/pulse` |
| Dashboard | Login JWT — hanya user terautentikasi |
| Broker ACL | ESP32 hanya boleh publish ke `production/counter/*` |

---

## 9. Deployment

```mermaid
flowchart LR
    subgraph Pabrik
        ESP["ESP32"]
        MOSQ_LOCAL["Mosquitto\n(opsional, lokal)"]
        ESP --> MOSQ_LOCAL
    end

    subgraph VPS
        MOSQ["Mosquitto Broker"]
        BRIDGE["MQTT Bridge\n(PM2 / systemd)"]
        NEXT["Next.js App\n(PM2 / Docker)"]
        DB[("SQLite volume")]
        NEXT --> DB
        BRIDGE --> NEXT
        MOSQ --> BRIDGE
    end

    MOSQ_LOCAL -.->|internet| MOSQ
    USER["Operator Browser"] --> NEXT
```

**Urutan menjalankan di server:**

```bash
# 1. MQTT Broker
mosquitto -c /etc/mosquitto/mosquitto.conf

# 2. Next.js App
npm run build && npm start          # port 3000

# 3. MQTT Bridge
node mqtt-bridge/index.js           # subscribe & forward ke :3000
```

---

## 10. Variabel Lingkungan

```env
# Server Next.js
ADMIN_USERNAME=admin
ADMIN_PASSWORD=admin123
JWT_SECRET=ubah-ini-di-produksi
IOT_API_TOKEN=token-rahasia-esp32

# MQTT Bridge (service terpisah)
MQTT_BROKER_URL=mqtt://localhost:1883
MQTT_USERNAME=esp32_user
MQTT_PASSWORD=password-broker
MQTT_TOPIC_PULSE=production/counter/pulse
MQTT_TOPIC_BATCH=production/counter/batch
API_BASE_URL=http://localhost:3000
```

---

## 11. Status Implementasi

| Komponen | Status | Lokasi |
|---|---|---|
| Dashboard Web | ✅ Selesai | `src/components/Dashboard.tsx` |
| API `/api/iot/pulse` | ✅ Selesai | `src/app/api/iot/pulse/route.ts` |
| Logika counter & shift | ✅ Selesai | `src/lib/production.ts` |
| Database SQLite | ✅ Selesai | `src/lib/db.ts` |
| MQTT Bridge Service | ⬜ Belum dibuat | `mqtt-bridge/` (rencana) |
| Firmware ESP32 | ⬜ Belum dibuat | Repo terpisah |
| MQTT Broker setup | ⬜ Belum dikonfigurasi | VPS / lokal |

---

## 12. Langkah Implementasi Selanjutnya

1. **Setup MQTT Broker** — install Mosquitto di VPS, buat user & ACL
2. **Buat MQTT Bridge** — service Node.js subscribe topik, forward ke `/api/iot/pulse`
3. **Firmware ESP32** — koneksi WiFi, publish pulse, buffer NVS
4. **Uji end-to-end** — pulse sensor → MQTT → bridge → dashboard update < 2 detik
5. **Produksi** — aktifkan TLS, ganti token default, backup database rutin
