# Keep DeviceAdminReceiver and IPC entry points
-keep class app.aegisquest.dpc.dpc.AegisQuestDeviceAdminReceiver { *; }
-keep class app.aegisquest.dpc.vpn.AegisQuestVpnService { *; }
-keep class app.aegisquest.dpc.location.LiveLocationGeofenceService { *; }
-keep class app.aegisquest.dpc.ipc.LauncherIpcService { *; }
