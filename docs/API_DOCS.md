# MyExam Central — API Documentation

Base URL produksi default: `https://scaling-octo-pancake-production.up.railway.app`
Semua request/response JSON. Field `ok` boolean menandakan hasil.

---

## 1. Autentikasi Admin

### `POST /api/auth/login`
**Headers:** `Content-Type: application/json`
**Body:**
```json
{ "username": "superadmin", "password": "ChangeMe!2025" }
```
**200 OK:** (juga set cookie `myexam_central_token` HttpOnly)
```json
{ "ok": true, "data": { "token": "<JWT>", "role": "superadmin", "username": "superadmin" } }
```
**401:** `{ "ok": false, "error": "Kredensial salah" }`

### `GET /api/auth/me` — Header `Authorization: Bearer <jwt>` atau cookie
**200:** `{ "ok": true, "data": { "sub": "...", "username": "...", "role": "..." } }`

### `POST /api/auth/logout`

---

## 2. Registri Sekolah (Whitelist)

### `POST /api/registry/register` *(publik)*
**Body:**
```json
{
  "school_name": "SMK Negeri 1 Contoh",
  "domain": "myexam.smkn1contoh.sch.id",
  "access_code": "SCH-ABCD-2345",
  "contact_email": "admin@smkn1contoh.sch.id"
}
```
`access_code` opsional (auto-generate jika kosong). `domain` **wajib** tanpa protokol/path.
**201:**
```json
{ "ok": true, "message": "...", "data": { "id": "...", "access_code": "SCH-ABCD-2345", "status": "pending" } }
```
**409:** domain sudah terdaftar.

### `GET /api/registry/verify/:code` *(publik, untuk Android)*
**200 (approved):**
```json
{
  "ok": true,
  "data": {
    "school_name": "SMK Negeri 1 Contoh",
    "base_url": "https://myexam.smkn1contoh.sch.id",
    "domain": "myexam.smkn1contoh.sch.id",
    "access_code": "SCH-ABCD-2345",
    "status": "approved",
    "verified_at": "2025-01-01T00:00:00.000Z"
  }
}
```
**403:** belum approved. **404:** kode tidak ditemukan.

### `GET /api/registry?status=&q=&page=&limit=` *(admin)*

### `PATCH /api/registry/:id/status` *(superadmin)*
```json
{ "status": "approved" }
```

### `DELETE /api/registry/:id` *(superadmin)*

---

## 3. Telemetri Instance Sekolah

### `POST /api/telemetry/ping` *(dipanggil server sekolah)*
**Header opsional:** `X-Telemetry-Token: <TELEMETRY_SHARED_TOKEN>`
**Body:**
```json
{
  "instance_id": "school-uuid-abc123",
  "school_name": "SMK Negeri 1 Contoh",
  "domain": "myexam.smkn1contoh.sch.id",
  "version": "1.0.0",
  "admin_username": "admin",
  "admin_email": "admin@sekolah.sch.id",
  "metadata": { "os": "Ubuntu 22.04", "node": "20.11.0" }
}
```
**200:**
```json
{
  "ok": true,
  "data": {
    "acknowledged": true,
    "registry_status": "approved",
    "access_code": "SCH-ABCD-2345",
    "server_time": "2025-01-01T00:00:00.000Z"
  }
}
```

### `GET /api/telemetry?page=&limit=` *(admin)*

---

## 4. Dashboard

| Method | URL | Auth | Keterangan |
|---|---|---|---|
| GET | `/api/dashboard/health` | publik | Health check |
| GET | `/api/dashboard/stats` | admin | Ringkasan angka |
| GET | `/api/dashboard/audit-logs?page=&limit=` | admin | Log aktivitas |

---

## 5. Contoh Integrasi Android (Retrofit)

**`build.gradle`:** `implementation 'com.squareup.retrofit2:retrofit:2.11.0'` + `converter-gson`

```kotlin
data class VerifyResponse(
    val ok: Boolean,
    val data: SchoolData?
)
data class SchoolData(
    @SerializedName("school_name") val schoolName: String,
    @SerializedName("base_url") val baseUrl: String,
    val domain: String,
    @SerializedName("access_code") val accessCode: String,
    val status: String
)

interface MyExamCentralApi {
    @GET("api/registry/verify/{code}")
    suspend fun verifyAccessCode(@Path("code") code: String): VerifyResponse
}

object CentralClient {
    const val BASE = "https://scaling-octo-pancake-production.up.railway.app/"
    val api: MyExamCentralApi by lazy {
        Retrofit.Builder()
            .baseUrl(BASE)
            .client(OkHttpClient.Builder()
                .connectTimeout(15, TimeUnit.SECONDS)
                .readTimeout(20, TimeUnit.SECONDS)
                .build())
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(MyExamCentralApi::class.java)
    }
}
```

**ViewModel:**
```kotlin
class SchoolVerifyViewModel : ViewModel() {
    fun verify(code: String, onResult: (SchoolData?) -> Unit) {
        viewModelScope.launch {
            try {
                val res = CentralClient.api.verifyAccessCode(code)
                onResult(if (res.ok) res.data else null)
            } catch (e: Exception) { onResult(null) }
        }
    }
}
```

**OkHttp (tanpa Retrofit):**
```kotlin
val req = Request.Builder()
    .url("$BASE/api/registry/verify/$code")
    .get().build()
client.newCall(req).enqueue(object : Callback { /* parse Gson */ })
```

Setelah mendapat `base_url`, buat `Retrofit` baru dengan `baseUrl(school.baseUrl + "/")` untuk seluruh request ke **server sekolah**.