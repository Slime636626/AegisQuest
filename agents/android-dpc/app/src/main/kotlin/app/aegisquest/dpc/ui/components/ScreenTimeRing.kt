package app.aegisquest.dpc.ui.components

import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.domain.AppRule
import app.aegisquest.dpc.domain.Routine
import app.aegisquest.dpc.domain.RoutineCondition
import app.aegisquest.dpc.guard.LiveScreenTimeMeter
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicDanger
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicGoldBright
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface
import app.aegisquest.dpc.ui.theme.NordicSurfaceElevated
import java.util.Calendar

data class TimelineSegment(
    val routineId: String,
    val name: String,
    val startFraction: Float,
    val endFraction: Float,
    val enabled: Boolean,
)

/**
 * Pure helper: computes sweep angle (0f..360f) for [ScreenTimeRing].
 */
fun computeRingSweepAngle(remainingMinutes: Int, limitMinutes: Int): Float {
    val safeLimit = limitMinutes.coerceAtLeast(1)
    val ratio = (remainingMinutes.toFloat() / safeLimit.toFloat()).coerceIn(0f, 1f)
    return ratio * 360f
}

/**
 * Pure helper: parses "HH:MM" into minutes since midnight (0..1440), or null if invalid.
 */
private fun parseTimeToMinutes(raw: String): Int? {
    val parts = raw.trim().split(":")
    if (parts.size != 2) return null
    val h = parts[0].toIntOrNull() ?: return null
    val m = parts[1].toIntOrNull() ?: return null
    if (h !in 0..23 || m !in 0..59) return null
    return h * 60 + m
}

/**
 * Pure helper: projects routine [RoutineCondition.TimeWindow] intervals onto a 00:00–24:00 bar.
 * Overnight windows (e.g., 21:00–07:00) split cleanly into two segments.
 */
fun computeRoutineTimelineSegments(routines: List<Routine>): List<TimelineSegment> {
    val out = mutableListOf<TimelineSegment>()
    for (routine in routines) {
        val windows = routine.conditions.filterIsInstance<RoutineCondition.TimeWindow>()
        for (tw in windows) {
            val startMin = parseTimeToMinutes(tw.startTime) ?: continue
            val endMin = parseTimeToMinutes(tw.endTime) ?: continue
            if (startMin == endMin) continue
            if (startMin < endMin) {
                out.add(
                    TimelineSegment(
                        routineId = routine.id,
                        name = routine.name,
                        startFraction = (startMin / 1440f).coerceIn(0f, 1f),
                        endFraction = (endMin / 1440f).coerceIn(0f, 1f),
                        enabled = routine.enabled,
                    ),
                )
            } else {
                out.add(
                    TimelineSegment(
                        routineId = routine.id,
                        name = routine.name,
                        startFraction = (startMin / 1440f).coerceIn(0f, 1f),
                        endFraction = 1f,
                        enabled = routine.enabled,
                    ),
                )
                out.add(
                    TimelineSegment(
                        routineId = routine.id,
                        name = routine.name,
                        startFraction = 0f,
                        endFraction = (endMin / 1440f).coerceIn(0f, 1f),
                        enabled = routine.enabled,
                    ),
                )
            }
        }
    }
    return out
}

/**
 * Pure helper: filters app rules by search query and category pill label.
 */
fun filterAppRules(
    rules: List<AppRule>,
    query: String,
    categoryFilter: String,
): List<AppRule> {
    val q = query.trim().lowercase()
    return rules.filter { rule ->
        val matchesQuery = q.isEmpty() ||
            rule.label.lowercase().contains(q) ||
            rule.packageName.lowercase().contains(q)
        val matchesCat = when (categoryFilter) {
            "Všetky", "" -> true
            "Zablokované" -> rule.blocked
            "Hry" -> rule.appCategory.labelSk.contains("hr", ignoreCase = true) ||
                rule.category.contains("hr", ignoreCase = true)
            "Sociálne" -> rule.appCategory.labelSk.contains("sociál", ignoreCase = true) ||
                rule.category.contains("sociál", ignoreCase = true)
            "Video" -> rule.appCategory.labelSk.contains("video", ignoreCase = true) ||
                rule.category.contains("video", ignoreCase = true)
            "Vzdelávanie" -> rule.appCategory.labelSk.contains("eduk", ignoreCase = true) ||
                rule.category.contains("vzdel", ignoreCase = true)
            else -> rule.appCategory.labelSk.equals(categoryFilter, ignoreCase = true) ||
                rule.category.equals(categoryFilter, ignoreCase = true)
        }
        matchesQuery && matchesCat
    }
}

/**
 * Live circular screen-time ring with smooth rounded arc and NO trailing stop dot.
 */
@Composable
fun ScreenTimeRing(
    remainingSeconds: Long,
    limitMinutes: Int,
    modifier: Modifier = Modifier,
    size: Dp = 148.dp,
    strokeWidth: Dp = 11.dp,
    subtitle: String = "zostáva dnes",
) {
    val safeLimitSec = (limitMinutes.coerceAtLeast(1) * 60L).toFloat()
    val ratio = (remainingSeconds.toFloat() / safeLimitSec).coerceIn(0f, 1f)
    val animatedSweep by animateFloatAsState(
        targetValue = ratio * 360f,
        animationSpec = tween(durationMillis = 280),
        label = "screenTimeRingSweep",
    )
    val ringColor = when {
        ratio > 0.5f -> NordicSuccess
        ratio >= 0.2f -> NordicGold
        else -> NordicDanger
    }
    val trackColor = NordicBorder

    Box(
        modifier = modifier.size(size),
        contentAlignment = Alignment.Center,
    ) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val strokePx = strokeWidth.toPx()
            val inset = strokePx / 2f
            val arcSize = Size(this.size.width - strokePx, this.size.height - strokePx)
            val topLeft = Offset(inset, inset)
            drawArc(
                color = trackColor,
                startAngle = -90f,
                sweepAngle = 360f,
                useCenter = false,
                topLeft = topLeft,
                size = arcSize,
                style = Stroke(width = strokePx, cap = StrokeCap.Round),
            )
            if (animatedSweep > 0.5f) {
                drawArc(
                    color = ringColor,
                    startAngle = -90f,
                    sweepAngle = animatedSweep,
                    useCenter = false,
                    topLeft = topLeft,
                    size = arcSize,
                    style = Stroke(width = strokePx, cap = StrokeCap.Round),
                )
            }
        }
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            Text(
                text = LiveScreenTimeMeter.formatSecondsMmSs(remainingSeconds),
                style = MaterialTheme.typography.headlineSmall.copy(fontFeatureSettings = "tnum"),
                fontWeight = FontWeight.Bold,
                color = ringColor,
                maxLines = 1,
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.labelSmall,
                color = NordicMuted,
                maxLines = 1,
            )
        }
    }
}

/**
 * Horizontal 00:00–24:00 routine timeline showing active windows and current-time marker.
 */
@Composable
fun RoutineTimelineBar(
    routines: List<Routine>,
    modifier: Modifier = Modifier,
    onRoutineClick: (Routine) -> Unit = {},
) {
    val segments = computeRoutineTimelineSegments(routines)
    val cal = Calendar.getInstance()
    val nowFraction = ((cal.get(Calendar.HOUR_OF_DAY) * 60 + cal.get(Calendar.MINUTE)) / 1440f)
        .coerceIn(0f, 1f)

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(NordicSurface, RoundedCornerShape(14.dp))
            .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp),
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Text(
                text = "Dnešný prehľad (24 h)",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.SemiBold,
                color = NordicCream,
            )
            Text(
                text = "%02d:%02d".format(cal.get(Calendar.HOUR_OF_DAY), cal.get(Calendar.MINUTE)),
                style = MaterialTheme.typography.labelMedium.copy(fontFeatureSettings = "tnum"),
                color = NordicGoldBright,
                fontWeight = FontWeight.SemiBold,
            )
        }
        BoxWithConstraints(
            modifier = Modifier
                .fillMaxWidth()
                .height(34.dp)
                .clip(RoundedCornerShape(8.dp))
                .background(NordicSurfaceElevated),
        ) {
            val totalW = maxWidth
            segments.forEach { seg ->
                val startX = totalW * seg.startFraction
                val segW = (totalW * (seg.endFraction - seg.startFraction)).coerceAtLeast(8.dp)
                val targetRoutine = routines.firstOrNull { it.id == seg.routineId }
                Box(
                    modifier = Modifier
                        .offset(x = startX)
                        .width(segW)
                        .fillMaxHeight()
                        .padding(vertical = 4.dp, horizontal = 1.dp)
                        .clip(RoundedCornerShape(6.dp))
                        .background(
                            if (seg.enabled) NordicGold.copy(alpha = 0.28f)
                            else NordicMuted.copy(alpha = 0.16f),
                        )
                        .border(
                            1.dp,
                            if (seg.enabled) NordicGold.copy(alpha = 0.65f) else NordicBorder,
                            RoundedCornerShape(6.dp),
                        )
                        .clickable(enabled = targetRoutine != null) {
                            targetRoutine?.let(onRoutineClick)
                        },
                    contentAlignment = Alignment.CenterStart,
                ) {
                    Text(
                        text = seg.name,
                        style = MaterialTheme.typography.labelSmall,
                        color = if (seg.enabled) NordicCream else NordicMuted,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(horizontal = 4.dp),
                    )
                }
            }
            // Current-time marker
            Box(
                modifier = Modifier
                    .offset(x = (totalW * nowFraction) - 1.dp)
                    .width(2.dp)
                    .fillMaxHeight()
                    .background(NordicDanger),
            )
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            listOf("00:00", "06:00", "12:00", "18:00", "24:00").forEach { tick ->
                Text(
                    text = tick,
                    style = MaterialTheme.typography.labelSmall.copy(fontFeatureSettings = "tnum"),
                    color = NordicMuted,
                )
            }
        }
    }
}

/**
 * Clean Inset Grouped section container (zero nested card border soup).
 */
@Composable
fun InsetGroupedSection(
    modifier: Modifier = Modifier,
    title: String? = null,
    content: @Composable ColumnScope.() -> Unit,
) {
    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(6.dp),
    ) {
        if (!title.isNullOrBlank()) {
            Text(
                text = title,
                style = MaterialTheme.typography.labelLarge,
                color = NordicMuted,
                modifier = Modifier.padding(horizontal = 4.dp),
            )
        }
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(14.dp))
                .background(MaterialTheme.colorScheme.surfaceContainer)
                .border(1.dp, MaterialTheme.colorScheme.outlineVariant, RoundedCornerShape(14.dp)),
        ) {
            content()
        }
    }
}

@Composable
fun InsetRow(
    modifier: Modifier = Modifier,
    showDivider: Boolean = true,
    onClick: (() -> Unit)? = null,
    content: @Composable RowScope.() -> Unit,
) {
    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .then(if (onClick != null) Modifier.clickable(onClick = onClick) else Modifier)
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            content = content,
        )
        if (showDivider) {
            HorizontalDivider(
                modifier = Modifier.padding(start = 16.dp),
                color = MaterialTheme.colorScheme.outlineVariant,
            )
        }
    }
}
