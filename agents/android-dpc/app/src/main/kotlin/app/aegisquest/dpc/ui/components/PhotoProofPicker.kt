package app.aegisquest.dpc.ui.components

import android.content.Context
import android.graphics.BitmapFactory
import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.DeleteOutline
import androidx.compose.material.icons.rounded.PhotoLibrary
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.produceState
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.FileProvider
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicOrange
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurfaceElevated
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File

/**
 * Decodes a photo URI safely off the main thread with downsampling to prevent OOM.
 */
@Composable
fun rememberDecodedBitmap(photoUri: String?, maxDimension: Int = 1024): ImageBitmap? {
    val context = LocalContext.current
    val bitmap by produceState<ImageBitmap?>(initialValue = null, key1 = photoUri, key2 = maxDimension) {
        value = if (photoUri.isNullOrBlank()) {
            null
        } else {
            withContext(Dispatchers.IO) {
                decodeSampledBitmap(context, Uri.parse(photoUri), maxDimension)
            }
        }
    }
    return bitmap
}

private fun decodeSampledBitmap(context: Context, uri: Uri, maxDim: Int): ImageBitmap? = runCatching {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    context.contentResolver.openInputStream(uri)?.use { stream ->
        BitmapFactory.decodeStream(stream, null, bounds)
    }
    var sampleSize = 1
    while (bounds.outWidth / sampleSize > maxDim || bounds.outHeight / sampleSize > maxDim) {
        sampleSize *= 2
    }
    val opts = BitmapFactory.Options().apply { inSampleSize = sampleSize }
    context.contentResolver.openInputStream(uri)?.use { stream ->
        BitmapFactory.decodeStream(stream, null, opts)?.asImageBitmap()
    }
}.getOrNull()

private fun createTempPhotoUri(context: Context): Pair<Uri, File>? = runCatching {
    val dir = File(context.cacheDir, "quest_photos").apply { mkdirs() }
    val file = File(dir, "quest_${System.currentTimeMillis()}.jpg")
    val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
    uri to file
}.getOrNull()

private fun persistPickedPhoto(context: Context, sourceUri: Uri): String? = runCatching {
    val dir = File(context.filesDir, "quest_photos").apply { mkdirs() }
    val target = File(dir, "picked_${System.currentTimeMillis()}.jpg")
    context.contentResolver.openInputStream(sourceUri)?.use { input ->
        target.outputStream().use { output -> input.copyTo(output) }
    }
    FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", target).toString()
}.getOrNull()

/**
 * Real Camera (`TakePicture` via FileProvider) + Gallery (`PickVisualMedia`) photo proof picker
 * with decoded `ImageBitmap` thumbnail preview and clear kid-friendly Slovak labels.
 */
@Composable
fun PhotoProofPicker(
    photoUri: String?,
    onPhotoSelected: (String?) -> Unit,
    modifier: Modifier = Modifier,
) {
    val context = LocalContext.current
    var pendingCameraUri by remember { mutableStateOf<Uri?>(null) }
    var cameraError by remember { mutableStateOf<String?>(null) }

    val takePictureLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.TakePicture(),
    ) { success ->
        val uri = pendingCameraUri
        pendingCameraUri = null
        if (success && uri != null) {
            cameraError = null
            onPhotoSelected(uri.toString())
        }
    }

    val pickMediaLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia(),
    ) { uri ->
        if (uri != null) {
            cameraError = null
            val persisted = persistPickedPhoto(context, uri) ?: uri.toString()
            onPhotoSelected(persisted)
        }
    }

    val previewBitmap = rememberDecodedBitmap(photoUri)

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        if (photoUri != null && previewBitmap != null) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(190.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .border(1.5.dp, NordicSuccess, RoundedCornerShape(14.dp))
                    .background(NordicSurfaceElevated),
            ) {
                Image(
                    bitmap = previewBitmap,
                    contentDescription = "Vybraná fotka k úlohe",
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxWidth().height(190.dp),
                )
                Row(
                    modifier = Modifier
                        .align(Alignment.TopStart)
                        .padding(10.dp)
                        .background(NordicCarbon.copy(alpha = 0.85f), RoundedCornerShape(999.dp))
                        .padding(horizontal = 10.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.CheckCircle,
                        contentDescription = null,
                        tint = NordicSuccess,
                        modifier = Modifier.size(16.dp),
                    )
                    Text(
                        text = "Fotka je pridaná",
                        style = MaterialTheme.typography.labelMedium,
                        color = NordicCream,
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                OutlinedButton(
                    onClick = {
                        val created = createTempPhotoUri(context)
                        if (created != null) {
                            pendingCameraUri = created.first
                            runCatching { takePictureLauncher.launch(created.first) }
                                .onFailure {
                                    cameraError = "Fotoaparát nie je dostupný, vyber fotku z galérie."
                                }
                        }
                    },
                    modifier = Modifier
                        .weight(1f)
                        .semantics(mergeDescendants = true) {},
                ) {
                    Icon(Icons.Rounded.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp), tint = NordicGold)
                    Spacer(Modifier.width(6.dp))
                    Text("Odfotiť znova", color = NordicGold)
                }
                OutlinedButton(
                    onClick = { onPhotoSelected(null) },
                    modifier = Modifier.semantics(mergeDescendants = true) {},
                ) {
                    Icon(Icons.Rounded.DeleteOutline, contentDescription = null, modifier = Modifier.size(18.dp), tint = NordicOrange)
                    Spacer(Modifier.width(4.dp))
                    Text("Odstrániť", color = NordicOrange)
                }
            }
        } else {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(NordicSurfaceElevated, RoundedCornerShape(14.dp))
                    .border(1.dp, NordicBorder, RoundedCornerShape(14.dp))
                    .padding(16.dp),
            ) {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                ) {
                    Icon(
                        imageVector = Icons.Rounded.CameraAlt,
                        contentDescription = null,
                        tint = NordicGold,
                        modifier = Modifier.size(34.dp),
                    )
                    Text(
                        text = if (photoUri != null) "Fotka sa načítava..." else "Pridaj fotku ako dôkaz",
                        style = MaterialTheme.typography.bodyMedium,
                        color = NordicMuted,
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                    ) {
                        Button(
                            onClick = {
                                val created = createTempPhotoUri(context)
                                if (created == null) {
                                    cameraError = "Fotoaparát nie je dostupný, vyber fotku z galérie."
                                } else {
                                    pendingCameraUri = created.first
                                    runCatching { takePictureLauncher.launch(created.first) }
                                        .onFailure {
                                            cameraError = "Fotoaparát nie je dostupný, vyber fotku z galérie."
                                        }
                                }
                            },
                            colors = ButtonDefaults.buttonColors(
                                containerColor = NordicGold,
                                contentColor = NordicCarbon,
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .semantics(mergeDescendants = true) {},
                        ) {
                            Icon(Icons.Rounded.CameraAlt, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Odfotiť", fontWeight = FontWeight.SemiBold)
                        }
                        OutlinedButton(
                            onClick = {
                                runCatching {
                                    pickMediaLauncher.launch(
                                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly),
                                    )
                                }.onFailure {
                                    cameraError = "Galéria sa nepodarila otvoriť."
                                }
                            },
                            modifier = Modifier
                                .weight(1f)
                                .semantics(mergeDescendants = true) {},
                        ) {
                            Icon(Icons.Rounded.PhotoLibrary, contentDescription = null, modifier = Modifier.size(18.dp), tint = NordicCream)
                            Spacer(Modifier.width(6.dp))
                            Text("Vybrať fotku", color = NordicCream)
                        }
                    }
                }
            }
        }

        if (cameraError != null) {
            Text(
                text = cameraError!!,
                style = MaterialTheme.typography.bodySmall,
                color = NordicOrange,
            )
        }
    }
}
