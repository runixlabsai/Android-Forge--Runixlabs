export function generateTwaManifestJson(baseUrl: string): string {
  const safeBase = (baseUrl || "https://runix-hub.tailnet-name.ts.net").trim().replace(/\/+$/, "");
  let host = "runix-hub.tailnet-name.ts.net";
  try {
    host = new URL(safeBase).host;
  } catch {
    host = "runix-hub.tailnet-name.ts.net";
  }

  return JSON.stringify(
    {
      packageId: "com.runixforge.console",
      host,
      name: "Runix Forge",
      launcherName: "RunixForge",
      display: "standalone",
      themeColor: "#020502",
      navigationColor: "#020502",
      navigationColorDark: "#020502",
      backgroundColor: "#000000",
      enableNotifications: true,
      startUrl: "/?source=twa",
      iconUrl: `${safeBase}/pwa-512x512.png`,
      maskableIconUrl: `${safeBase}/pwa-maskable-512x512.png`,
      splashScreenFadeOutDuration: 250,
      signingKey: {
        path: "./android.keystore",
        alias: "runix-release",
      },
      appVersionName: "2.4.0",
      appVersionCode: 240,
      shortcuts: [
        {
          name: "Automation Hub",
          shortName: "Automate",
          url: `${safeBase}/?tab=automation&source=twa_shortcut`,
          chosenIconUrl: `${safeBase}/pwa-192x192.png`,
        },
        {
          name: "Termux Terminal",
          shortName: "Terminal",
          url: `${safeBase}/?tab=terminal&source=twa_shortcut`,
          chosenIconUrl: `${safeBase}/pwa-192x192.png`,
        },
      ],
      generatorApp: "bubblewrap-cli",
      webManifestUrl: `${safeBase}/manifest.webmanifest`,
      fallbackType: "customtabs",
      features: {
        locationDelegation: { enabled: false },
        playBilling: { enabled: false },
      },
    },
    null,
    2
  );
}

export function generateKotlinAndroidBridge(baseUrl: string): string {
  const safeBase = (baseUrl || "https://runix-hub.tailnet-name.ts.net").trim().replace(/\/+$/, "");
  return `// =============================================================================
// Runix Forge Native Android Automation Companion (Kotlin)
// Includes: BroadcastReceiver, Quick Settings TileService, WorkManager Sync
// Default Endpoint (Tailscale MagicDNS or HTTPS): ${safeBase}
//
// AndroidManifest.xml registrations:
//   <uses-permission android:name="android.permission.INTERNET" />
//   <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />
//   <receiver android:name=".RunixBroadcastReceiver" android:exported="true"
//             android:permission="com.runixforge.permission.DISPATCH">
//     <intent-filter>
//       <action android:name="com.runixforge.action.DISPATCH" />
//     </intent-filter>
//   </receiver>
//   <service android:name=".RunixQuickTileService" android:exported="true"
//            android:icon="@drawable/ic_runix"
//            android:permission="android.permission.BIND_QUICK_SETTINGS_TILE">
//     <intent-filter>
//       <action android:name="android.service.quicksettings.action.QS_TILE" />
//     </intent-filter>
//   </service>
// =============================================================================
package com.runixforge.console

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import androidx.work.*
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.TimeUnit

object RunixConfig {
    // Inject via BuildConfig or EncryptedSharedPreferences in production builds
    const val BASE_URL = "${safeBase}"
    const val DISPATCH_URL = "\$BASE_URL/api/automation/dispatch"
    const val ACTION_DISPATCH = "com.runixforge.action.DISPATCH"
}

class RunixBroadcastReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != RunixConfig.ACTION_DISPATCH) return
        val taskAction = intent.getStringExtra("action") ?: "health_probe"
        val idempotencyKey = intent.getStringExtra("idempotency_key")
            ?: "broadcast_\${UUID.randomUUID().toString().take(8)}"
        val payloadJson = intent.getStringExtra("payload") ?: "{}"

        val data = workDataOf(
            "action" to taskAction,
            "idempotencyKey" to idempotencyKey,
            "payload" to payloadJson,
            "source" to "android_broadcast"
        )

        val request = OneTimeWorkRequestBuilder<RunixDispatchWorker>()
            .setInputData(data)
            .setConstraints(
                Constraints.Builder()
                    .setRequiredNetworkType(NetworkType.CONNECTED)
                    .build()
            )
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()

        WorkManager.getInstance(context).enqueueUniqueWork(
            "runix_\$idempotencyKey",
            ExistingWorkPolicy.KEEP,
            request
        )
    }
}

class RunixDispatchWorker(
    appContext: Context,
    params: WorkerParameters
) : Worker(appContext, params) {
    override fun doWork(): Result {
        val action = inputData.getString("action") ?: "health_probe"
        val key = inputData.getString("idempotencyKey") ?: "wm_\${System.currentTimeMillis()}"
        val source = inputData.getString("source") ?: "workmanager"
        val rawPayload = inputData.getString("payload") ?: "{}"
        val token = BuildConfig.RUNIX_AUTOMATION_TOKEN

        val body = JSONObject().apply {
            put("action", action)
            put("idempotencyKey", key)
            put("source", source)
            put("payload", JSONObject(rawPayload))
        }

        val conn = (URL(RunixConfig.DISPATCH_URL).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 10_000
            readTimeout = 20_000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("X-Runix-Source", source)
            if (token.isNotBlank()) {
                setRequestProperty("Authorization", "Bearer \$token")
            }
        }

        return try {
            OutputStreamWriter(conn.outputStream).use { it.write(body.toString()) }
            val code = conn.responseCode
            if (code in 200..299 || code == 422) Result.success()
            else if (code in 500..599 || code == 429) Result.retry()
            else Result.failure()
        } catch (_: Exception) {
            Result.retry()
        } finally {
            conn.disconnect()
        }
    }
}

class RunixQuickTileService : TileService() {
    override fun onStartListening() {
        qsTile?.apply {
            state = Tile.STATE_ACTIVE
            label = "Runix Probe"
            updateTile()
        }
    }

    override fun onClick() {
        val work = OneTimeWorkRequestBuilder<RunixDispatchWorker>()
            .setInputData(
                workDataOf(
                    "action" to "health_probe",
                    "idempotencyKey" to "tile_\${System.currentTimeMillis() / 1000}",
                    "source" to "quick_settings_tile"
                )
            )
            .build()
        WorkManager.getInstance(this).enqueue(work)
        qsTile?.apply {
            subtitle = "Dispatched"
            updateTile()
        }
    }
}
`;
}
