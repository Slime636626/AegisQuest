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
import app.aegisquest.dpc.ui.pixelart.PixelHeroAvatarCanvas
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
            .background(NordicSurface, RoundedCornerShape(14.dp))
            .border(1.5.dp, if (auraItem != null) auraColor.copy(alpha = 0.65f) else NordicBorder, RoundedCornerShape(14.dp))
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
                        shape = RoundedCornerShape(12.dp),
                    )
                    .border(1.dp, auraColor.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                    .padding(6.dp),
                contentAlignment = Alignment.Center,
            ) {
                PixelHeroAvatarCanvas(
                    avatar = avatar,
                    modifier = Modifier.fillMaxSize(),
                )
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
