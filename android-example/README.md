# Android integration example (Kotlin + Retrofit)

Use the central URL from build configuration, defaulting to `https://scaling-octo-pancake-production.up.railway.app`. Validate discovery responses before creating a school Retrofit client. Do not send NIS, passwords, answers, or exam tokens to central.

```kotlin
data class ResolveResponse(val school_name: String, val school_code: String, val server_url: String)
interface CentralApi { @GET("/api/schools/resolve/{code}") suspend fun resolve(@Path("code") code: String): ResolveResponse }
fun validateSchoolUrl(raw: String): HttpUrl {
  val url = raw.toHttpUrl()
  require(url.isHttps && url.username.isEmpty() && url.password.isEmpty())
  require(url.encodedPath == "/" || url.encodedPath.isEmpty())
  require(url.query == null && url.fragment == null)
  return url
}
fun schoolRetrofit(url: HttpUrl, token: String? = null): Retrofit {
  val client = OkHttpClient.Builder().addInterceptor { chain ->
    val request = chain.request().newBuilder().apply { if (token != null) header("X-Attempt-Token", token) }.build()
    chain.proceed(request)
  }.build()
  return Retrofit.Builder().baseUrl(url).client(client).addConverterFactory(MoshiConverterFactory.create()).build()
}
```

Flow: user enters school code → `CentralApi.resolve` → validate HTTPS URL → create Retrofit client → `POST /api/exams/join` with room code + NIS + optional room token → store `attempt_token` in Android Keystore-backed encrypted storage → send `X-Attempt-Token` on status/questions/answer/submit/log requests. Autosave answers sequentially (one in-flight request per attempt); retry only network/5xx failures with bounded exponential backoff and the same answer payload. Use `server_time` and `deadline_at` to derive remaining time; submit at zero and accept idempotent submitted response. Never enable OkHttp BODY logging in release builds. The example is integration guidance, not a complete Android application.
