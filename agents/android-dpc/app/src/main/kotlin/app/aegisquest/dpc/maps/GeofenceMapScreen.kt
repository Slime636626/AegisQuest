package app.aegisquest.dpc.maps

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.location.Location
import android.location.LocationManager
import android.os.Build
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.MyLocation
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.core.content.ContextCompat
import com.google.android.gms.maps.CameraUpdateFactory
import kotlinx.coroutines.launch
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import app.aegisquest.dpc.location.GeofenceEvaluator
import app.aegisquest.dpc.location.GeofenceZone
import app.aegisquest.dpc.location.LocationSample
import com.google.android.gms.maps.MapsApiSettings
import com.google.android.gms.maps.model.BitmapDescriptorFactory
import com.google.android.gms.maps.model.CameraPosition
import com.google.android.gms.maps.model.LatLng
import com.google.maps.android.compose.Circle
import com.google.maps.android.compose.GoogleMap
import com.google.maps.android.compose.MapProperties
import com.google.maps.android.compose.MapUiSettings
import com.google.maps.android.compose.Marker
import com.google.maps.android.compose.MarkerState
import com.google.maps.android.compose.rememberCameraPositionState
import java.util.Locale
import java.util.UUID
import kotlin.math.roundToInt

// Nordic Carbon & Gold design tokens
private val CarbonCanvas = Color(0xFF141413)
private val CarbonSurface = Color(0xFF20201E)
private val CarbonBorder = Color(0xFF32322E)
private val GoldAccent = Color(0xFFEAB308)
private val GoldBright = Color(0xFFFACC15)
private val InkPrimary = Color(0xFFF9F9F8)
private val InkMuted = Color(0xFFA1A1AA)
private val SafeGreen = Color(0xFF15803D)
private val SchoolAmber = Color(0xFFCA8A04)
private val DangerRed = Color(0xFFDC2626)

private const val MIN_RADIUS_METERS = 50f
private const val MAX_RADIUS_METERS = 2000f
private const val DEFAULT_RADIUS_METERS = 200f
private const val GMP_ATTRIBUTION_ID = "gmp_git_agentskills_v1"

private val DefaultViewportCenter = LatLng(48.1486, 17.1077)

enum class GeofenceZoneType(
    val label: String,
    val color: Color,
    val markerHue: Float,
) {
    HOME("Home", SafeGreen, BitmapDescriptorFactory.HUE_GREEN),
    SCHOOL("School", SchoolAmber, BitmapDescriptorFactory.HUE_YELLOW),
    ACTIVITY("Activity", GoldAccent, BitmapDescriptorFactory.HUE_ORANGE),
}

private fun inferZoneType(zoneName: String): GeofenceZoneType {
    val lower = zoneName.lowercase(Locale.ROOT)
    return when {
        "school" in lower || "škola" in lower || "skola" in lower -> GeofenceZoneType.SCHOOL
        "activity" in lower || "krúžok" in lower || "kruzok" in lower || "sport" in lower || "šport" in lower ->
            GeofenceZoneType.ACTIVITY
        else -> GeofenceZoneType.HOME
    }
}

/**
 * Native Jetpack Compose Geofence Zone editor backed by Google Maps Compose.
 *
 * Requires Gradle dependencies in `app/build.gradle.kts`:
 * - `implementation("com.google.maps.android:maps-compose:6.4.1")`
 * - `implementation("com.google.android.gms:play-services-maps:19.0.0")`
 *
 * Terms of Service: https://cloud.google.com/maps-platform/terms?utm_campaign=gmp_git_agentskills_v1
 */
@Composable
fun GeofenceMapScreen(
    zones: List<GeofenceZone>,
    childLocation: LocationSample?,
    onAddZone: (GeofenceZone) -> Unit,
    onDeleteZone: (String) -> Unit,
    hasMapsKey: Boolean,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    val coroutineScope = rememberCoroutineScope()

    LaunchedEffect(Unit) {
        runCatching {
            MapsApiSettings.addInternalUsageAttributionId(context, GMP_ATTRIBUTION_ID)
        }
    }

    val initialCenter = remember(childLocation, zones) {
        when {
            childLocation != null -> LatLng(childLocation.latitude, childLocation.longitude)
            zones.isNotEmpty() -> LatLng(zones.first().latitude, zones.first().longitude)
            else -> DefaultViewportCenter
        }
    }

    var zoneName by remember { mutableStateOf("") }
    var selectedType by remember { mutableStateOf(GeofenceZoneType.HOME) }
    var radiusMeters by remember { mutableFloatStateOf(DEFAULT_RADIUS_METERS) }
    var draftLatLng by remember { mutableStateOf(initialCenter) }
    var latInput by remember { mutableStateOf(String.format(Locale.US, "%.6f", initialCenter.latitude)) }
    var lngInput by remember { mutableStateOf(String.format(Locale.US, "%.6f", initialCenter.longitude)) }

    val cameraPositionState = rememberCameraPositionState {
        position = CameraPosition.fromLatLngZoom(initialCenter, 14f)
    }

    var isLocatingGps by remember { mutableStateOf(false) }

    fun applyGpsLocation(location: Location) {
        val pos = LatLng(location.latitude, location.longitude)
        draftLatLng = pos
        latInput = String.format(Locale.US, "%.6f", pos.latitude)
        lngInput = String.format(Locale.US, "%.6f", pos.longitude)
        if (hasMapsKey) {
            coroutineScope.launch {
                runCatching {
                    cameraPositionState.animate(CameraUpdateFactory.newLatLngZoom(pos, 15f))
                }
            }
        }
        val acc = location.accuracy.roundToInt()
        Toast.makeText(
            context,
            if (acc > 0) "Poloha nájdená (±$acc m)" else "Poloha nájdená!",
            Toast.LENGTH_SHORT,
        ).show()
    }

    @SuppressLint("MissingPermission")
    fun fetchCurrentGpsLocation() {
        val manager = context.getSystemService(Context.LOCATION_SERVICE) as? LocationManager
        if (manager == null) {
            Toast.makeText(context, "GPS služba nie je dostupná.", Toast.LENGTH_SHORT).show()
            return
        }
        val bestLastKnown = listOf(
            LocationManager.GPS_PROVIDER,
            LocationManager.NETWORK_PROVIDER,
        ).mapNotNull { provider ->
            runCatching { manager.getLastKnownLocation(provider) }.getOrNull()
        }.maxByOrNull { it.time }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            val provider = if (runCatching { manager.isProviderEnabled(LocationManager.GPS_PROVIDER) }.getOrDefault(false)) {
                LocationManager.GPS_PROVIDER
            } else {
                LocationManager.NETWORK_PROVIDER
            }
            isLocatingGps = true
            val started = runCatching {
                manager.getCurrentLocation(
                    provider,
                    null,
                    ContextCompat.getMainExecutor(context),
                ) { loc ->
                    isLocatingGps = false
                    if (loc != null) {
                        applyGpsLocation(loc)
                    } else if (bestLastKnown != null) {
                        applyGpsLocation(bestLastKnown)
                    } else {
                        Toast.makeText(context, "Nepodarilo sa získať GPS polohu.", Toast.LENGTH_SHORT).show()
                    }
                }
            }.isSuccess
            if (!started) {
                isLocatingGps = false
                if (bestLastKnown != null) applyGpsLocation(bestLastKnown)
                else Toast.makeText(context, "GPS poloha nie je k dispozícii.", Toast.LENGTH_SHORT).show()
            }
        } else {
            if (bestLastKnown != null) applyGpsLocation(bestLastKnown)
            else Toast.makeText(context, "Nepodarilo sa získať GPS polohu.", Toast.LENGTH_SHORT).show()
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions(),
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
            grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            fetchCurrentGpsLocation()
        } else {
            Toast.makeText(context, "Pre nájdenie polohy povoľ prístup k GPS.", Toast.LENGTH_SHORT).show()
        }
    }

    fun onUseMyLocationClick() {
        val hasFine = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_FINE_LOCATION,
        ) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(
            context,
            Manifest.permission.ACCESS_COARSE_LOCATION,
        ) == PackageManager.PERMISSION_GRANTED
        if (hasFine || hasCoarse) {
            fetchCurrentGpsLocation()
        } else {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION,
                ),
            )
        }
    }

    val textFieldColors = OutlinedTextFieldDefaults.colors(
        focusedBorderColor = GoldAccent,
        unfocusedBorderColor = CarbonBorder,
        focusedTextColor = InkPrimary,
        unfocusedTextColor = InkPrimary,
        focusedLabelColor = GoldBright,
        unfocusedLabelColor = InkMuted,
        cursorColor = GoldBright,
        focusedContainerColor = CarbonCanvas,
        unfocusedContainerColor = CarbonCanvas,
    )

    Column(
        modifier = modifier
            .fillMaxSize()
            .background(CarbonCanvas)
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Column {
            Text(
                text = "Safety Zones",
                style = MaterialTheme.typography.titleLarge,
                color = InkPrimary,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = "Tap the map or enter exact coordinates to create a zone.",
                style = MaterialTheme.typography.bodySmall,
                color = InkMuted,
            )
        }

        // Interactive Google Map or graceful coordinate fallback when MAPS_API_KEY is absent
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .height(250.dp),
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(1.dp, CarbonBorder),
            color = CarbonSurface,
        ) {
            if (hasMapsKey) {
                GoogleMap(
                    modifier = Modifier.fillMaxSize(),
                    cameraPositionState = cameraPositionState,
                    properties = MapProperties(isMyLocationEnabled = false),
                    uiSettings = MapUiSettings(
                        zoomControlsEnabled = true,
                        mapToolbarEnabled = false,
                        compassEnabled = true,
                    ),
                    onMapClick = { tapped ->
                        draftLatLng = tapped
                        latInput = String.format(Locale.US, "%.6f", tapped.latitude)
                        lngInput = String.format(Locale.US, "%.6f", tapped.longitude)
                    },
                ) {
                    // Saved geofence zones
                    zones.forEach { zone ->
                        val center = LatLng(zone.latitude, zone.longitude)
                        val type = inferZoneType(zone.name)
                        val markerState = remember(zone.id, zone.latitude, zone.longitude) {
                            MarkerState(position = center)
                        }
                        Circle(
                            center = center,
                            radius = zone.radiusMeters,
                            fillColor = type.color.copy(alpha = 0.20f),
                            strokeColor = type.color,
                            strokeWidth = 3f,
                        )
                        Marker(
                            state = markerState,
                            title = zone.name,
                            snippet = "${zone.radiusMeters.roundToInt()} m",
                            icon = BitmapDescriptorFactory.defaultMarker(type.markerHue),
                        )
                    }

                    // Draft preview pin & circle
                    val draftState = remember(draftLatLng) { MarkerState(position = draftLatLng) }
                    Circle(
                        center = draftLatLng,
                        radius = radiusMeters.toDouble(),
                        fillColor = selectedType.color.copy(alpha = 0.14f),
                        strokeColor = GoldBright,
                        strokeWidth = 4f,
                    )
                    Marker(
                        state = draftState,
                        title = zoneName.ifBlank { selectedType.label },
                        snippet = "New zone · ${radiusMeters.roundToInt()} m",
                        icon = BitmapDescriptorFactory.defaultMarker(BitmapDescriptorFactory.HUE_AZURE),
                    )

                    // Live child device marker
                    if (childLocation != null) {
                        val childPos = LatLng(childLocation.latitude, childLocation.longitude)
                        val childState = remember(childLocation.latitude, childLocation.longitude) {
                            MarkerState(position = childPos)
                        }
                        Marker(
                            state = childState,
                            title = "Child Device",
                            snippet = if (childLocation.isMock) {
                                "Simulated location detected"
                            } else {
                                "Accuracy ±${childLocation.accuracyMeters.roundToInt()} m"
                            },
                            icon = BitmapDescriptorFactory.defaultMarker(
                                if (childLocation.isMock) BitmapDescriptorFactory.HUE_RED
                                else BitmapDescriptorFactory.HUE_ORANGE,
                            ),
                        )
                    }
                }
            } else {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(20.dp),
                    contentAlignment = Alignment.Center,
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        Surface(
                            shape = RoundedCornerShape(999.dp),
                            color = GoldAccent.copy(alpha = 0.16f),
                            border = BorderStroke(1.dp, GoldAccent.copy(alpha = 0.5f)),
                        ) {
                            Text(
                                text = "Manual Coordinate Mode",
                                color = GoldBright,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 4.dp),
                            )
                        }
                        Text(
                            text = "Add MAPS_API_KEY in local.properties (and enable Maps SDK billing) to display the interactive Google Map.",
                            color = InkMuted,
                            style = MaterialTheme.typography.bodySmall,
                        )
                        Text(
                            text = "Configured zones: ${zones.size}",
                            color = InkPrimary,
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }
            }
        }

        // Zone editor controls
        Surface(
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(14.dp),
            border = BorderStroke(1.dp, CarbonBorder),
            color = CarbonSurface,
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                Button(
                    onClick = { onUseMyLocationClick() },
                    enabled = !isLocatingGps,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = GoldAccent,
                        contentColor = CarbonCanvas,
                    ),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth().height(48.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.MyLocation,
                        contentDescription = null,
                        modifier = Modifier.size(18.dp),
                    )
                    Spacer(Modifier.width(8.dp))
                    Text(
                        text = if (isLocatingGps) "Hľadám GPS…" else "Moja poloha (GPS)",
                        fontWeight = FontWeight.Bold,
                    )
                }

                OutlinedTextField(
                    value = zoneName,
                    onValueChange = { zoneName = it },
                    label = { Text("Zone name") },
                    placeholder = { Text("e.g. Home, School, Soccer") },
                    singleLine = true,
                    colors = textFieldColors,
                    modifier = Modifier.fillMaxWidth(),
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    GeofenceZoneType.entries.forEach { type ->
                        val selected = type == selectedType
                        FilterChip(
                            selected = selected,
                            onClick = { selectedType = type },
                            label = { Text(type.label, fontSize = 12.sp) },
                            leadingIcon = {
                                Box(
                                    modifier = Modifier
                                        .size(8.dp)
                                        .clip(CircleShape)
                                        .background(type.color),
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = CarbonCanvas,
                                labelColor = InkMuted,
                                selectedContainerColor = type.color.copy(alpha = 0.22f),
                                selectedLabelColor = InkPrimary,
                            ),
                            border = FilterChipDefaults.filterChipBorder(
                                enabled = true,
                                selected = selected,
                                borderColor = CarbonBorder,
                                selectedBorderColor = GoldAccent,
                            ),
                        )
                    }
                }

                if (!hasMapsKey) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                    ) {
                        OutlinedTextField(
                            value = latInput,
                            onValueChange = { value ->
                                latInput = value
                                value.toDoubleOrNull()?.let { lat ->
                                    draftLatLng = LatLng(lat, draftLatLng.longitude)
                                }
                            },
                            label = { Text("Latitude") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            colors = textFieldColors,
                            modifier = Modifier.weight(1f),
                        )
                        OutlinedTextField(
                            value = lngInput,
                            onValueChange = { value ->
                                lngInput = value
                                value.toDoubleOrNull()?.let { lng ->
                                    draftLatLng = LatLng(draftLatLng.latitude, lng)
                                }
                            },
                            label = { Text("Longitude") },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            colors = textFieldColors,
                            modifier = Modifier.weight(1f),
                        )
                    }
                }

                Column {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                    ) {
                        Text("Radius", color = InkMuted, style = MaterialTheme.typography.bodySmall)
                        Text(
                            text = "${radiusMeters.roundToInt()} m",
                            color = GoldBright,
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                    Slider(
                        value = radiusMeters,
                        onValueChange = { radiusMeters = it.coerceIn(MIN_RADIUS_METERS, MAX_RADIUS_METERS) },
                        valueRange = MIN_RADIUS_METERS..MAX_RADIUS_METERS,
                        colors = SliderDefaults.colors(
                            thumbColor = GoldBright,
                            activeTrackColor = GoldAccent,
                            inactiveTrackColor = CarbonBorder,
                        ),
                    )
                }

                Button(
                    onClick = {
                        val lat = latInput.toDoubleOrNull() ?: draftLatLng.latitude
                        val lng = lngInput.toDoubleOrNull() ?: draftLatLng.longitude
                        val displayName = zoneName.trim().ifEmpty { selectedType.label }
                        onAddZone(
                            GeofenceZone(
                                id = "zone_${UUID.randomUUID().toString().take(8)}",
                                name = displayName,
                                latitude = lat,
                                longitude = lng,
                                radiusMeters = radiusMeters.roundToInt().toDouble(),
                            ),
                        )
                        zoneName = ""
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = GoldAccent,
                        contentColor = CarbonCanvas,
                    ),
                    shape = RoundedCornerShape(10.dp),
                    modifier = Modifier.fillMaxWidth(),
                ) {
                    Text(text = "Save Zone", fontWeight = FontWeight.Bold)
                }
            }
        }

        // Saved zone list
        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            if (zones.isEmpty()) {
                item {
                    Text(
                        text = "No safety zones configured yet.",
                        color = InkMuted,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(vertical = 8.dp),
                    )
                }
            } else {
                items(zones, key = { it.id }) { zone ->
                    val type = inferZoneType(zone.name)
                    val distanceText = childLocation?.let { loc ->
                        val meters = GeofenceEvaluator.haversineMeters(
                            loc.latitude,
                            loc.longitude,
                            zone.latitude,
                            zone.longitude,
                        )
                        if (meters <= zone.radiusMeters) "Inside (${meters.roundToInt()} m)"
                        else "${meters.roundToInt()} m away"
                    }
                    Surface(
                        modifier = Modifier.fillMaxWidth(),
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, CarbonBorder),
                        color = CarbonSurface,
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(10.dp)
                                    .clip(CircleShape)
                                    .background(type.color),
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = zone.name,
                                    color = InkPrimary,
                                    fontWeight = FontWeight.SemiBold,
                                    style = MaterialTheme.typography.bodyMedium,
                                )
                                Text(
                                    text = buildString {
                                        append(
                                            String.format(
                                                Locale.US,
                                                "%.4f, %.4f · %d m",
                                                zone.latitude,
                                                zone.longitude,
                                                zone.radiusMeters.roundToInt(),
                                            ),
                                        )
                                        if (distanceText != null) {
                                            append(" · ")
                                            append(distanceText)
                                        }
                                    },
                                    color = InkMuted,
                                    style = MaterialTheme.typography.bodySmall,
                                )
                            }
                            OutlinedButton(
                                onClick = { onDeleteZone(zone.id) },
                                border = BorderStroke(1.dp, DangerRed.copy(alpha = 0.5f)),
                                colors = ButtonDefaults.outlinedButtonColors(contentColor = DangerRed),
                                shape = RoundedCornerShape(8.dp),
                            ) {
                                Text("Delete", fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}
