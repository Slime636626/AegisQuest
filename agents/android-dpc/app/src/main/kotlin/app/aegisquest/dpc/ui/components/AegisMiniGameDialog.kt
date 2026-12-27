package app.aegisquest.dpc.ui.components

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import app.aegisquest.dpc.ui.theme.NordicBorder
import app.aegisquest.dpc.ui.theme.NordicCarbon
import app.aegisquest.dpc.ui.theme.NordicCream
import app.aegisquest.dpc.ui.theme.NordicGold
import app.aegisquest.dpc.ui.theme.NordicGoldBright
import app.aegisquest.dpc.ui.theme.NordicMuted
import app.aegisquest.dpc.ui.theme.NordicOrange
import app.aegisquest.dpc.ui.theme.NordicPurple
import app.aegisquest.dpc.ui.theme.NordicSuccess
import app.aegisquest.dpc.ui.theme.NordicSurface
import kotlinx.coroutines.delay
import kotlin.math.hypot
import kotlin.random.Random

private data class QuizQuestion(
    val prompt: String,
    val options: List<String>,
    val correctIndex: Int,
)

private val QUIZ_BANK = listOf(
    QuizQuestion("Koľko je 7 × 8?", listOf("48", "54", "56", "64"), 2),
    QuizQuestion("Koľko minút má 1,5 hodiny?", listOf("75", "80", "90", "100"), 2),
    QuizQuestion("Ktorá planéta je najbližšie k Slnku?", listOf("Venuša", "Merkúr", "Mars", "Zem"), 1),
    QuizQuestion("Koľko je 45 + 37?", listOf("72", "82", "84", "92"), 1),
    QuizQuestion("Koľko strán má šesťuholník?", listOf("5", "6", "7", "8"), 1),
    QuizQuestion("Ktorý oceán je najväčší?", listOf("Atlantický", "Indický", "Tichý", "Severný"), 2),
    QuizQuestion("Koľko je 120 ÷ 4?", listOf("25", "30", "35", "40"), 1),
)

private data class ArenaOrb(
    val xFrac: Float,
    val yFrac: Float,
    val isStar: Boolean,
)

/**
 * Interactive "Aegis Aréna" mini-game dialog (costs 1 heroEnergy, max 5 plays/day):
 * - **Blesková výzva**: 5 quick math/logic questions
 * - **Chytaj hviezdy**: 15s Canvas tap-reflex game (tap golden stars, dodge storm clouds!)
 */
@Composable
fun AegisMiniGameDialog(
    heroEnergy: Int,
    playsToday: Int,
    onDismiss: () -> Unit,
    onGameComplete: (baseXp: Int, baseCoins: Int) -> Unit,
) {
    var mode by remember { mutableStateOf<String?>(null) } // null, "QUIZ", "STARS", "DONE"
    var finalScore by remember { mutableIntStateOf(0) }
    var earnedXp by remember { mutableIntStateOf(0) }
    var earnedCoins by remember { mutableIntStateOf(0) }

    val canPlay = heroEnergy >= 1 && playsToday < 5

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = NordicSurface,
        title = { Text("Aegis Aréna", color = NordicGoldBright, fontWeight = FontWeight.Bold) },
        text = {
            when (mode) {
                null -> {
                    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                        Text(
                            text = "Energia: $heroEnergy · Dnes odohrané: $playsToday / 5",
                            style = MaterialTheme.typography.labelLarge,
                            color = if (canPlay) NordicOrange else NordicMuted,
                        )
                        if (!canPlay) {
                            Text(
                                text = if (heroEnergy < 1) {
                                    "Splň návyk alebo úlohu a získaj +1 energiu!"
                                } else {
                                    "Na dnes si už odohral všetkých 5 hier. Skvelá práca!"
                                },
                                style = MaterialTheme.typography.bodySmall,
                                color = NordicCream,
                            )
                        } else {
                            Button(
                                onClick = { mode = "QUIZ" },
                                colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon),
                                modifier = Modifier.fillMaxWidth().height(48.dp),
                            ) { Text("Blesková výzva (5 otázok)", fontWeight = FontWeight.Bold) }
                            Button(
                                onClick = { mode = "STARS" },
                                colors = ButtonDefaults.buttonColors(containerColor = NordicPurple, contentColor = NordicCarbon),
                                modifier = Modifier.fillMaxWidth().height(48.dp),
                            ) { Text("Chytaj hviezdy (15 sekúnd)", fontWeight = FontWeight.Bold) }
                        }
                    }
                }

                "QUIZ" -> {
                    val questions = remember { QUIZ_BANK.shuffled().take(5) }
                    var index by remember { mutableIntStateOf(0) }
                    var correct by remember { mutableIntStateOf(0) }
                    val q = questions[index]

                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text("Otázka ${index + 1} / ${questions.size}", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                        Text(q.prompt, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = NordicCream)
                        q.options.forEachIndexed { optIdx, label ->
                            OutlinedButton(
                                onClick = {
                                    val nextCorrect = if (optIdx == q.correctIndex) correct + 1 else correct
                                    correct = nextCorrect
                                    if (index + 1 < questions.size) {
                                        index++
                                    } else {
                                        finalScore = nextCorrect
                                        earnedXp = 15 + nextCorrect * 6
                                        earnedCoins = 8 + nextCorrect * 4
                                        onGameComplete(earnedXp, earnedCoins)
                                        mode = "DONE"
                                    }
                                },
                                modifier = Modifier.fillMaxWidth(),
                            ) {
                                Text(label, color = NordicCream, fontWeight = FontWeight.SemiBold)
                            }
                        }
                    }
                }

                "STARS" -> {
                    var timeLeft by remember { mutableIntStateOf(15) }
                    var score by remember { mutableIntStateOf(0) }
                    var orbs by remember {
                        mutableStateOf(
                            List(4) { i ->
                                ArenaOrb(
                                    xFrac = 0.2f + Random.nextFloat() * 0.6f,
                                    yFrac = 0.2f + Random.nextFloat() * 0.6f,
                                    isStar = i != 3,
                                )
                            },
                        )
                    }

                    LaunchedEffect(Unit) {
                        while (timeLeft > 0) {
                            delay(1_000L)
                            timeLeft--
                            orbs = List(4) { i ->
                                ArenaOrb(
                                    xFrac = 0.16f + Random.nextFloat() * 0.68f,
                                    yFrac = 0.16f + Random.nextFloat() * 0.68f,
                                    isStar = i != 3,
                                )
                            }
                        }
                        finalScore = score
                        earnedXp = (15 + score * 3).coerceAtMost(60)
                        earnedCoins = (8 + score * 2).coerceAtMost(40)
                        onGameComplete(earnedXp, earnedCoins)
                        mode = "DONE"
                    }

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("Skóre: $score", style = MaterialTheme.typography.labelLarge, color = NordicGoldBright, fontWeight = FontWeight.Bold)
                            Text("Čas: ${timeLeft}s", style = MaterialTheme.typography.labelLarge, color = NordicOrange, fontWeight = FontWeight.Bold)
                        }
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(220.dp)
                                .clip(RoundedCornerShape(16.dp))
                                .background(NordicCarbon)
                                .border(1.dp, NordicBorder, RoundedCornerShape(16.dp))
                                .pointerInput(orbs) {
                                    detectTapGestures { tap ->
                                        val w = size.width.toFloat()
                                        val h = size.height.toFloat()
                                        val hitIdx = orbs.indexOfFirst { orb ->
                                            hypot(tap.x - orb.xFrac * w, tap.y - orb.yFrac * h) <= 58f
                                        }
                                        if (hitIdx >= 0) {
                                            val hit = orbs[hitIdx]
                                            score = if (hit.isStar) score + 1 else (score - 1).coerceAtLeast(0)
                                            orbs = orbs.toMutableList().apply {
                                                this[hitIdx] = ArenaOrb(
                                                    xFrac = 0.16f + Random.nextFloat() * 0.68f,
                                                    yFrac = 0.16f + Random.nextFloat() * 0.68f,
                                                    isStar = hit.isStar,
                                                )
                                            }
                                        }
                                    }
                                },
                        ) {
                            val starColor = NordicGoldBright
                            Canvas(modifier = Modifier.fillMaxSize()) {
                                orbs.forEach { orb ->
                                    val c = Offset(orb.xFrac * size.width, orb.yFrac * size.height)
                                    if (orb.isStar) {
                                        drawCircle(color = starColor.copy(alpha = 0.25f), radius = 34f, center = c)
                                        drawCircle(color = starColor, radius = 22f, center = c)
                                    } else {
                                        drawCircle(color = Color(0xFF64748B), radius = 26f, center = c)
                                    }
                                }
                            }
                        }
                        Text("Ťukaj na zlaté hviezdy, vyhni sa búrkovým mrakom!", style = MaterialTheme.typography.labelSmall, color = NordicMuted)
                    }
                }

                "DONE" -> {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp), horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.fillMaxWidth()) {
                        Text("Skvelá hra!", style = MaterialTheme.typography.headlineSmall, color = NordicSuccess, fontWeight = FontWeight.Bold)
                        Text("Skóre: $finalScore", style = MaterialTheme.typography.titleMedium, color = NordicCream)
                        Text("+$earnedXp XP · +$earnedCoins Coins (s bonusmi)", style = MaterialTheme.typography.labelLarge, color = NordicGoldBright, fontWeight = FontWeight.Bold)
                    }
                }
            }
        },
        confirmButton = {
            if (mode == "DONE") {
                Button(onClick = onDismiss, colors = ButtonDefaults.buttonColors(containerColor = NordicGold, contentColor = NordicCarbon)) {
                    Text("Super!", fontWeight = FontWeight.Bold)
                }
            }
        },
        dismissButton = {
            if (mode != "DONE") {
                TextButton(onClick = onDismiss) { Text("Zavrieť", color = NordicMuted) }
            }
        },
    )
}
