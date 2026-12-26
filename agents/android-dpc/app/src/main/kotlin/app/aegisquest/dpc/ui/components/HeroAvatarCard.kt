package app.aegisquest.dpc.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.domain.CosmeticCatalog
import app.aegisquest.dpc.domain.HeroAvatarConfig
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGoldBright
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicSurface

/**
 * Charming Habitica-inspired custom Compose Canvas Hero Avatar & Companion Pet Card.
 * Renders Background Aura + Hero (outfit, cape, face, eyes, hat) + Companion Pet.
 */
@Composable
fun HeroAvatarCard(
    heroName: String,
    level: Int,
    streakDays: Int,
    avatar: HeroAvatarConfig,
    modifier: Modifier = Modifier,
) {
    val auraItem = CosmeticCatalog.byId(avatar.equippedAura)
    val outfitItem = CosmeticCatalog.byId(avatar.equippedOutfit)
    val hatItem = CosmeticCatalog.byId(avatar.equippedHat)
    val petItem = CosmeticCatalog.byId(avatar.equippedPet)

    val auraColor = Color(auraItem?.colorHex ?: 0xFF292926)
    val outfitColor = Color(outfitItem?.colorHex ?: 0xFF22C55E)
    val hatColor = Color(hatItem?.colorHex ?: 0xFFFACC15)
    val petColor = Color(petItem?.colorHex ?: 0xFFF97316)

    val moodText = when {
        streakDays >= 7 -> "Tvoj hrdina žiari! Skvelá séria!"
        streakDays >= 3 -> "Super tempo! Len tak ďalej."
        else -> "Pripravený na dnešné dobrodružstvo!"
    }

    Row(
        modifier = modifier
            .fillMaxWidth()
            .background(NordicSurface, RoundedCornerShape(22.dp))
            .border(1.dp, if (auraItem != null) auraColor.copy(alpha = 0.55f) else NordicBorder, RoundedCornerShape(22.dp))
            .padding(16.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Box(
            modifier = Modifier
                .size(116.dp)
                .background(
                    brush = Brush.radialGradient(
                        colors = listOf(auraColor.copy(alpha = 0.38f), NordicCarbon),
                    ),
                    shape = RoundedCornerShape(18.dp),
                )
                .border(1.dp, NordicBorder, RoundedCornerShape(18.dp)),
        ) {
            Canvas(modifier = Modifier.fillMaxSize()) {
                val w = size.width
                val h = size.height

                // Aura ring
                if (auraItem != null) {
                    drawCircle(
                        color = auraColor.copy(alpha = 0.22f),
                        radius = w * 0.44f,
                        center = Offset(w * 0.45f, h * 0.52f),
                    )
                }

                // Cape behind hero
                val capePath = Path().apply {
                    moveTo(w * 0.30f, h * 0.50f)
                    lineTo(w * 0.60f, h * 0.50f)
                    lineTo(w * 0.66f, h * 0.88f)
                    lineTo(w * 0.22f, h * 0.88f)
                    close()
                }
                drawPath(capePath, color = outfitColor.copy(alpha = 0.7f))

                // Hero torso / outfit
                drawRoundRect(
                    color = outfitColor,
                    topLeft = Offset(w * 0.32f, h * 0.52f),
                    size = Size(w * 0.26f, h * 0.30f),
                    cornerRadius = CornerRadius(12f, 12f),
                )

                // Hero head
                drawCircle(
                    color = Color(0xFFF3D2B3),
                    radius = w * 0.145f,
                    center = Offset(w * 0.45f, h * 0.39f),
                )

                // Eyes & smile
                drawCircle(color = NordicCarbon, radius = w * 0.02f, center = Offset(w * 0.405f, h * 0.38f))
                drawCircle(color = NordicCarbon, radius = w * 0.02f, center = Offset(w * 0.495f, h * 0.38f))
                drawArc(
                    color = NordicCarbon,
                    startAngle = 15f,
                    sweepAngle = 150f,
                    useCenter = false,
                    topLeft = Offset(w * 0.40f, h * 0.40f),
                    size = Size(w * 0.10f, h * 0.06f),
                    style = androidx.compose.ui.graphics.drawscope.Stroke(width = 3f),
                )

                // Hat
                if (hatItem != null) {
                    when (hatItem.iconKey) {
                        "crown" -> {
                            val crown = Path().apply {
                                moveTo(w * 0.32f, h * 0.27f)
                                lineTo(w * 0.34f, h * 0.16f)
                                lineTo(w * 0.41f, h * 0.23f)
                                lineTo(w * 0.45f, h * 0.14f)
                                lineTo(w * 0.49f, h * 0.23f)
                                lineTo(w * 0.56f, h * 0.16f)
                                lineTo(w * 0.58f, h * 0.27f)
                                close()
                            }
                            drawPath(crown, color = hatColor)
                        }
                        "wizard" -> {
                            val cone = Path().apply {
                                moveTo(w * 0.29f, h * 0.27f)
                                lineTo(w * 0.45f, h * 0.06f)
                                lineTo(w * 0.61f, h * 0.27f)
                                close()
                            }
                            drawPath(cone, color = hatColor)
                            drawRoundRect(
                                color = hatColor,
                                topLeft = Offset(w * 0.25f, h * 0.25f),
                                size = Size(w * 0.40f, h * 0.045f),
                                cornerRadius = CornerRadius(6f, 6f),
                            )
                        }
                        "headphones" -> {
                            drawArc(
                                color = hatColor,
                                startAngle = 180f,
                                sweepAngle = 180f,
                                useCenter = false,
                                topLeft = Offset(w * 0.29f, h * 0.22f),
                                size = Size(w * 0.32f, h * 0.28f),
                                style = androidx.compose.ui.graphics.drawscope.Stroke(width = 7f),
                            )
                            drawCircle(color = hatColor, radius = w * 0.045f, center = Offset(w * 0.30f, h * 0.39f))
                            drawCircle(color = hatColor, radius = w * 0.045f, center = Offset(w * 0.60f, h * 0.39f))
                        }
                        else -> {
                            drawRoundRect(
                                color = hatColor,
                                topLeft = Offset(w * 0.31f, h * 0.19f),
                                size = Size(w * 0.28f, h * 0.11f),
                                cornerRadius = CornerRadius(14f, 14f),
                            )
                        }
                    }
                }

                // Companion Pet (right bottom)
                if (petItem != null) {
                    val petCx = w * 0.78f
                    val petCy = h * 0.73f
                    // Ears
                    drawCircle(color = petColor, radius = w * 0.055f, center = Offset(petCx - w * 0.07f, petCy - w * 0.09f))
                    drawCircle(color = petColor, radius = w * 0.055f, center = Offset(petCx + w * 0.07f, petCy - w * 0.09f))
                    // Body/head
                    drawCircle(color = petColor, radius = w * 0.115f, center = Offset(petCx, petCy))
                    // Eyes
                    drawCircle(color = NordicCarbon, radius = w * 0.017f, center = Offset(petCx - w * 0.038f, petCy - w * 0.015f))
                    drawCircle(color = NordicCarbon, radius = w * 0.017f, center = Offset(petCx + w * 0.038f, petCy - w * 0.015f))
                    drawCircle(color = NordicCream, radius = w * 0.008f, center = Offset(petCx - w * 0.034f, petCy - w * 0.02f))
                    drawCircle(color = NordicCream, radius = w * 0.008f, center = Offset(petCx + w * 0.042f, petCy - w * 0.02f))
                }
            }
        }

        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = heroName,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
                color = NordicCream,
            )
            Text(
                text = "${avatar.baseClass.labelSk} · Úroveň $level",
                style = MaterialTheme.typography.labelLarge,
                color = NordicGoldBright,
                fontWeight = FontWeight.SemiBold,
            )
            if (petItem != null) {
                Text(
                    text = "Parťák: ${petItem.nameSk}",
                    style = MaterialTheme.typography.labelSmall,
                    color = petColor,
                )
            }
            Text(
                text = moodText,
                style = MaterialTheme.typography.bodySmall,
                color = NordicMuted,
            )
        }
    }
}
