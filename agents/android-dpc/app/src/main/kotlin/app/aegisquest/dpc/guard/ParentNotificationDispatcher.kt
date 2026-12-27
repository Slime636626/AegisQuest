package app.aegisquest.dpc.guard

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import app.aegisquest.dpc.R
import app.aegisquest.dpc.domain.DeviceRole
import app.aegisquest.dpc.domain.FamilyAlert

/**
 * Dispatches native high-priority notifications ONLY on parent-only devices.
 * STRICTLY suppressed on CHILD_DEVICE and UNCONFIGURED devices.
 */
object ParentNotificationDispatcher {
    const val CHANNEL_ID = "aegisquest_parent_requests"
    private const val CHANNEL_NAME = "Žiadosti detí o čas"

    fun shouldNotifyParent(
        deviceRole: DeviceRole,
        alert: FamilyAlert,
        notifiedIds: Set<String>,
    ): Boolean {
        if (deviceRole != DeviceRole.PARENT_ONLY_DEVICE) return false
        if (alert.kind != "TIME_REQUEST") return false
        if (alert.resolved) return false
        if (alert.id in notifiedIds) return false
        return true
    }

    fun notifyIfAllowed(
        context: Context,
        deviceRole: DeviceRole,
        alert: FamilyAlert,
        notifiedIds: MutableSet<String>,
    ): Boolean {
        if (!shouldNotifyParent(deviceRole, alert, notifiedIds)) return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return false
        }

        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            ?: return false
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                CHANNEL_NAME,
                NotificationManager.IMPORTANCE_HIGH,
            )
            manager.createNotificationChannel(channel)
        }

        val targetLabel = alert.targetAppLabel?.takeIf { it.isNotBlank() } ?: "Denný limit"
        val notification = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("${alert.title} žiada o +${alert.requestedMinutes} min ($targetLabel)")
            .setContentText(alert.message)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .build()

        return runCatching {
            NotificationManagerCompat.from(context).notify(alert.id.hashCode(), notification)
            notifiedIds.add(alert.id)
            true
        }.getOrDefault(false)
    }
}
