import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
}

val localProperties = Properties().apply {
    val file = rootProject.file("local.properties")
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}
val mapsApiKey: String = localProperties.getProperty("MAPS_API_KEY", "").trim()
val devModeKeyHash: String = localProperties.getProperty("DEV_MODE_KEY_HASH", "").trim()

val keystoreProperties = Properties().apply {
    val file = rootProject.file("keystore.properties")
    if (file.exists()) {
        file.inputStream().use { load(it) }
    }
}
val releaseStorePath: String = keystoreProperties.getProperty("storeFile")
    ?: System.getenv("AEGIS_KEYSTORE_PATH")
    ?: ""
val releaseStorePassword: String = keystoreProperties.getProperty("storePassword")
    ?: System.getenv("AEGIS_KEYSTORE_PASSWORD")
    ?: ""
val releaseKeyAlias: String = keystoreProperties.getProperty("keyAlias")
    ?: System.getenv("AEGIS_KEY_ALIAS")
    ?: ""
val releaseKeyPassword: String = keystoreProperties.getProperty("keyPassword")
    ?: System.getenv("AEGIS_KEY_PASSWORD")
    ?: releaseStorePassword
val releaseKeystoreFile = releaseStorePath.takeIf { it.isNotBlank() }?.let { rootProject.file(it) }

if (file("google-services.json").exists()) {
    apply(plugin = "com.google.gms.google-services")
}

android {
    namespace = "app.aegisquest.dpc"
    compileSdk = 35

    defaultConfig {
        applicationId = "app.aegisquest.dpc"
        minSdk = 26
        targetSdk = 35
        versionCode = 11
        versionName = "1.0.10"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
        manifestPlaceholders["MAPS_API_KEY"] = mapsApiKey
        buildConfigField("boolean", "HAS_MAPS_KEY", mapsApiKey.isNotBlank().toString())
        buildConfigField("String", "DEV_MODE_KEY_HASH", "\"${devModeKeyHash.replace("\"", "\\\"")}\"")
    }

    signingConfigs {
        if (releaseKeystoreFile != null && releaseKeystoreFile.exists() && releaseStorePassword.isNotBlank() && releaseKeyAlias.isNotBlank()) {
            create("release") {
                storeFile = releaseKeystoreFile
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfigs.findByName("release")?.let { signingConfig = it }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    buildFeatures {
        compose = true
        buildConfig = true
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }
}

dependencies {
    val composeBom = platform("androidx.compose:compose-bom:2024.12.01")
    implementation(composeBom)
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.activity:activity-compose:1.9.3")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("androidx.compose.ui:ui")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.material:material-icons-extended")

    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.9.0")
    implementation("org.json:json:20240303")

    // Firebase (SDK initialized only when google-services.json is configured)
    implementation(platform("com.google.firebase:firebase-bom:33.7.0"))
    implementation("com.google.firebase:firebase-auth-ktx")
    implementation("com.google.firebase:firebase-firestore-ktx")
    implementation("com.google.firebase:firebase-messaging-ktx")

    // Native Google Sign-In via AndroidX Credential Manager
    implementation("androidx.credentials:credentials:1.3.0")
    implementation("androidx.credentials:credentials-play-services-auth:1.3.0")
    implementation("com.google.android.libraries.identity.googleid:googleid:1.1.1")

    // Google Maps Compose for Geofence Zone Editor
    implementation("com.google.maps.android:maps-compose:6.4.1")
    implementation("com.google.android.gms:play-services-maps:19.2.0")

    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}

val syncChildLauncherAssets = tasks.register<Copy>("syncChildLauncherAssets") {
    val distDir = file("../../../apps/child-launcher/dist")
    onlyIf { distDir.exists() }
    from(distDir)
    into("src/main/assets/child-launcher")
}

tasks.named("preBuild") {
    dependsOn(syncChildLauncherAssets)
}
