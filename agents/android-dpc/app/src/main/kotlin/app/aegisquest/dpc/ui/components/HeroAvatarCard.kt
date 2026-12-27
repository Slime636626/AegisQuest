package app.aegisquest.dpc.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.domain.CosmeticCatalog
import app.aegisquest.dpc.domain.HeroAvatarConfig
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGoldBright
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicOrange
import app.aegisquest.dpc.ui.theme.NordicPurple
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface

/**
 * Upgraded Habitica-inspired Hero Avatar Card with layered aura sparkles,
 * detailed outfit/hat/pet art, live Energia & XP bars, and active RPG perk badges.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
fun HeroAvatarCard(
    heroName: String,
    level: Int,
    xp: Int = 0,
    heroEnergy: Int = 2,
    streakDays: Int,
    avatar: HeroAvatarConfig,
    modifier: Modifier = Modifier,
) {
    val auraItem = CosmeticCatalog.byId(avatar.equippedAura)
    val outfitItem = CosmeticCatalog.byId(avatar.equippedOutfit)
    val hatItem = CosmeticCatalog.byId(avatar.equippedHat)
    val petItem = CosmeticCatalog.byId(avatar.equippedPet)
    val bonuses = CosmeticCatalog.computeBonusMultipliers(avatar)

    val auraColor = Color(auraItem?.colorHex ?: 0xFF34342F)
    val outfitColor = Color(outfitItem?.colorHex ?: 0xFF22C55E)
    val hatColor = Color(hatItem?.colorHex ?: 0xFFFACC15)
    val petColor = Color(petItem?.colorHex ?: 0xFFF97316)

    val xpInLevel = (xp % 100).coerceIn(0, 99)
    val xpProgress = xpInLevel / 100f
    val energyProgress = (heroEnergy.coerceIn(0, 10) / 10f)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(NordicSurface, RoundedCornerShape(22.dp))
            .border(1.5.dp, if (auraItem != null) auraColor.copy(alpha = 0.65f) else NordicBorder, RoundedCornerShape(22.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            Box(
                modifier = Modifier
                    .size(120.dp)
                    .background(
                        brush = Brush.radialGradient(
                            colors = listOf(auraColor.copy(alpha = 0.45f), NordicCarbon),
                        ),
                        shape = RoundedCornerShape(18.dp),
                    )
                    .border(1.dp, auraColor.copy(alpha = 0.4f), RoundedCornerShape(18.dp)),
            ) {
                val canvasGoldBright = NordicGoldBright
                val canvasPurple = NordicPurple
                val canvasCarbon = NordicCarbon
                val canvasCream = NordicCream
                Canvas(modifier = Modifier.fillMaxSize()) {
                    val w = size.width
                    val h = size.height

                    // Sparkles & layered aura rings
                    drawCircle(color = auraColor.copy(alpha = 0.16f), radius = w * 0.46f, center = Offset(w * 0.44f, h * 0.50f))
                    drawCircle(color = auraColor.copy(alpha = 0.24f), radius = w * 0.34f, center = Offset(w * 0.44f, h * 0.50f))
                    drawCircle(color = canvasGoldBright.copy(alpha = 0.8f), radius = 3f, center = Offset(w * 0.15f, h * 0.22f))
                    drawCircle(color = canvasPurple.copy(alpha = 0.8f), radius = 3.5f, center = Offset(w * 0.82f, h * 0.20f))
                    drawCircle(color = canvasGoldBright.copy(alpha = 0.7f), radius = 2.5f, center = Offset(w * 0.75f, h * 0.40f))

                    // Cape behind hero
                    val capePath = Path().apply {
                        moveTo(w * 0.28f, h * 0.50f)
                        lineTo(w * 0.60f, h * 0.50f)
                        lineTo(w * 0.67f, h * 0.89f)
                        lineTo(w * 0.20f, h * 0.89f)
                        close()
                    }
                    drawPath(capePath, color = outfitColor.copy(alpha = 0.72f))

                    // Hero torso / outfit with gold belt
                    drawRoundRect(
                        color = outfitColor,
                        topLeft = Offset(w * 0.31f, h * 0.52f),
                        size = Size(w * 0.26f, h * 0.31f),
                        cornerRadius = CornerRadius(14f, 14f),
                    )
                    drawRect(
                        color = canvasGoldBright.copy(alpha = 0.85f),
                        topLeft = Offset(w * 0.31f, h * 0.67f),
                        size = Size(w * 0.26f, h * 0.045f),
                    )

                    // Hero head & warm cheeks
                    drawCircle(color = Color(0xFFF3D2B3), radius = w * 0.15f, center = Offset(w * 0.44f, h * 0.39f))
                    drawCircle(color = Color(0xFFF9A8D4).copy(alpha = 0.4f), radius = w * 0.028f, center = Offset(w * 0.36f, h * 0.42f))
                    drawCircle(color = Color(0xFFF9A8D4).copy(alpha = 0.4f), radius = w * 0.028f, center = Offset(w * 0.52f, h * 0.42f))
                    drawCircle(color = canvasCarbon, radius = w * 0.021f, center = Offset(w * 0.395f, h * 0.38f))
                    drawCircle(color = canvasCarbon, radius = w * 0.021f, center = Offset(w * 0.485f, h * 0.38f))
                    drawCircle(color = canvasCream, radius = w * 0.008f, center = Offset(w * 0.401f, h * 0.372f))
                    drawCircle(color = canvasCream, radius = w * 0.008f, center = Offset(w * 0.491f, h * 0.372f))
                    drawArc(
                        color = canvasCarbon,
                        startAngle = 15f,
                        sweepAngle = 150f,
                        useCenter = false,
                        topLeft = Offset(w * 0.39f, h * 0.40f),
                        size = Size(w * 0.10f, h * 0.06f),
                        style = Stroke(width = 3.2f),
                    )

                    // Hat
                    if (hatItem != null) {
                        when (hatItem.iconKey) {
                            "crown" -> {
                                val crown = Path().apply {
                                    moveTo(w * 0.31f, h * 0.27f)
                                    lineTo(w * 0.33f, h * 0.15f)
                                    lineTo(w * 0.40f, h * 0.23f)
                                    lineTo(w * 0.44f, h * 0.13f)
                                    lineTo(w * 0.48f, h * 0.23f)
                                    lineTo(w * 0.55f, h * 0.15f)
                                    lineTo(w * 0.57f, h * 0.27f)
                                    close()
                                }
                                drawPath(crown, color = hatColor)
                            }
                            "wizard" -> {
                                val cone = Path().apply {
                                    moveTo(w * 0.28f, h * 0.27f)
                                    lineTo(w * 0.44f, h * 0.05f)
                                    lineTo(w * 0.60f, h * 0.27f)
                                    close()
                                }
                                drawPath(cone, color = hatColor)
                                drawRoundRect(color = hatColor, topLeft = Offset(w * 0.24f, h * 0.25f), size = Size(w * 0.40f, h * 0.045f), cornerRadius = CornerRadius(6f, 6f))
                            }
                            "headphones" -> {
                                drawArc(color = hatColor, startAngle = 180f, sweepAngle = 180f, useCenter = false, topLeft = Offset(w * 0.28f, h * 0.21f), size = Size(w * 0.32f, h * 0.29f), style = Stroke(width = 7f))
                                drawCircle(color = hatColor, radius = w * 0.045f, center = Offset(w * 0.29f, h * 0.39f))
                                drawCircle(color = hatColor, radius = w * 0.045f, center = Offset(w * 0.59f, h * 0.39f))
                            }
                            else -> drawRoundRect(color = hatColor, topLeft = Offset(w * 0.30f, h * 0.18f), size = Size(w * 0.28f, h * 0.11f), cornerRadius = CornerRadius(14f, 14f))
                        }
                    }

                    // Expressive Companion Pet
                    if (petItem != null) {
                        val px = w * 0.78f
                        val py = h * 0.73f
                        drawCircle(color = petColor, radius = w * 0.056f, center = Offset(px - w * 0.072f, py - w * 0.095f))
                        drawCircle(color = petColor, radius = w * 0.056f, center = Offset(px + w * 0.072f, py - w * 0.095f))
                        drawCircle(color = petColor, radius = w * 0.12f, center = Offset(px, py))
                        drawCircle(color = canvasCarbon, radius = w * 0.018f, center = Offset(px - w * 0.04f, py - w * 0.015f))
                        drawCircle(color = canvasCarbon, radius = w * 0.018f, center = Offset(px + w * 0.04f, py - w * 0.015f))
                        drawCircle(color = canvasCream, radius = w * 0.008f, center = Offset(px - w * 0.036f, py - w * 0.022f))
                        drawCircle(color = canvasCream, radius = w * 0.008f, center = Offset(px + w * 0.044f, py - w * 0.022f))
                    }
                }
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(heroName, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = NordicCream)
                Text("${avatar.baseClass.labelSk} · Úroveň $level", style = MaterialTheme.typography.labelLarge, color = NordicGoldBright, fontWeight = FontWeight.SemiBold)

                // XP bar
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("XP: $xpInLevel / 100", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                    LinearProgressIndicator(
                        progress = { xpProgress },
                        color = NordicPurple,
                        trackColor = NordicBorder,
                        drawStopIndicator = {},
                        gapSize = 0.dp,
                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(999.dp)),
                    )
                }
                // Energia bar
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("Energia: $heroEnergy / 10", style = MaterialTheme.typography.labelSmall, color = NordicOrange)
                    LinearProgressIndicator(
                        progress = { energyProgress },
                        color = NordicOrange,
                        trackColor = NordicBorder,
                        drawStopIndicator = {},
                        gapSize = 0.dp,
                        modifier = Modifier.fillMaxWidth().height(6.dp).clip(RoundedCornerShape(999.dp)),
                    )
                }
                if (streakDays > 0) {
                    Text("Séria: $streakDays dní", style = MaterialTheme.typography.labelSmall, color = NordicSuccess, fontWeight = FontWeight.SemiBold)
                }
            }
        }

        // Active RPG Perk Badges
        if (bonuses.totalCoinBonusPct > 0 || bonuses.totalXpBonusPct > 0) {
            FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (bonuses.totalCoinBonusPct > 0) {
                    PerkBadge("+${bonuses.totalCoinBonusPct}% Coins", NordicGoldBright)
                }
                if (bonuses.totalXpBonusPct > 0) {
                    PerkBadge("+${bonuses.totalXpBonusPct}% XP", NordicPurple)
                }
                if (petItem != null) {
                    PerkBadge("Parťák: ${petItem.nameSk}", petColor)
                }
            }
        }
    }
}

@Composable
private fun PerkBadge(text: String, color: Color) {
    Text(
        text = text,
        style = MaterialTheme.typography.labelSmall,
        fontWeight = FontWeight.Bold,
        color = color,
        modifier = Modifier
            .background(color.copy(alpha = 0.14f), RoundedCornerShape(999.dp))
            .padding(horizontal = 10.dp, vertical = 4.dp),
    )
}
