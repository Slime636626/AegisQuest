# Keep AegisQuest app entry points, receivers, services, and data models
-keep class app.aegisquest.dpc.** { *; }
-dontwarn app.aegisquest.dpc.**

# Keep DeviceAdminReceiver and IPC entry points
-keep class app.aegisquest.dpc.dpc.AegisQuestDeviceAdminReceiver { *; }
-keep class app.aegisquest.dpc.vpn.AegisQuestVpnService { *; }
-keep class app.aegisquest.dpc.location.LiveLocationGeofenceService { *; }
-keep class app.aegisquest.dpc.ipc.LauncherIpcService { *; }

# Keep Firebase SDK
-keep class com.google.firebase.** { *; }
-dontwarn com.google.firebase.**

# Keep Google Sign-In & AndroidX Credentials
-keep class com.google.android.libraries.identity.googleid.** { *; }
-keep class androidx.credentials.** { *; }
-dontwarn androidx.credentials.**

# Keep org.json
-keep class org.json.** { *; }
-dontwarn org.json.**
