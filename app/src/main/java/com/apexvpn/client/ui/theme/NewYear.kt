package com.apexvpn.client.ui.theme

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.unit.dp
import com.apexvpn.client.data.Design
import kotlin.math.sin

// ─── 3.25. Новогоднее оформление: ночное небо, гирлянда, снежные холмы с ёлками и снег ───
// Включается само по расписанию из пульта (праздники) или вручную в «Оформлении».

/** Новый год — полночная синева, красный и золото. */
internal fun newYearPalette() = Palette(
    dark = true,
    bg = Color.Transparent,
    base = Color(0xFF0A1630),
    surface = Color(0xFF12224A).copy(alpha = 0.88f),
    surfaceHigh = Color(0xFF1C3060),
    outline = Color(0xFF2A3E6E),
    divider = Color.White.copy(alpha = 0.08f),
    text = Color(0xFFF3F7FF),
    textDim = Color(0xFF9DB0D6),
    accent = Color(0xFFFF4D5E),
    accentSoft = Color(0xFFFF4D5E).copy(alpha = 0.2f),
    accentText = Color(0xFFFF8C96),
    selectedCard = lerp(Color(0xFF0A1630), Color(0xFFFF4D5E), 0.14f),
    heroCard = Color(0xFF16285A).copy(alpha = 0.9f),
    brand1 = Color(0xFFFF4D5E),
    brand2 = Color(0xFFF4C95D),
    radius = 24.dp,
    cardBorder = Color(0xFFF4C95D).copy(alpha = 0.18f),
    backdrop = Backdrop.NewYear,
    design = Design.NewYear,
)

/** Снежинки: x, y, размер, скорость, фаза покачивания. */
private val flakes: List<FloatArray> by lazy {
    val r = java.util.Random(2027)
    List(70) { floatArrayOf(r.nextFloat(), r.nextFloat(), 1.2f + r.nextFloat() * 2.8f, 0.03f + r.nextFloat() * 0.05f, r.nextFloat() * 6.28f) }
}

/** Звёзды на небе. */
private val skyStars: List<FloatArray> by lazy {
    val r = java.util.Random(31)
    List(55) { floatArrayOf(r.nextFloat(), r.nextFloat() * 0.55f, 0.5f + r.nextFloat() * 1.3f, r.nextFloat() * 6.28f) }
}

private val bulbColors = listOf(Color(0xFFFF4D5E), Color(0xFFF4C95D), Color(0xFF4ADE80), Color(0xFF60A5FA), Color(0xFFE879F9))

/** Фон. В «Плавном режиме» — без движения (снег стоит, гирлянда не мигает). */
@Composable
internal fun NewYearBackground(modifier: Modifier, p: Palette) {
    val time = remember { mutableFloatStateOf(0f) }
    if (!Apex.feel.smooth) {
        // Непрерывное время (без скачка раз в минуту, как у повторяющейся анимации)
        androidx.compose.runtime.LaunchedEffect(Unit) {
            val start = androidx.compose.runtime.withFrameNanos { it }
            while (true) androidx.compose.runtime.withFrameNanos { time.floatValue = (it - start) / 1_000_000_000f }
        }
    }
    Canvas(modifier.fillMaxSize()) {
        // Время читается только здесь — каждый кадр перерисовывается холст, а не весь экран
        drawNewYear(p, time.floatValue)
    }
}

internal fun DrawScope.drawNewYear(p: Palette, t: Float) {
    val w = size.width
    val h = size.height
    // Небо и мягкое северное сияние
    drawRect(Brush.verticalGradient(listOf(Color(0xFF050B1C), p.base, Color(0xFF13285A))))
    drawCircle(Brush.radialGradient(listOf(Color(0xFF2DD4BF).copy(alpha = 0.16f), Color.Transparent), Offset(w * 0.2f, h * 0.18f), w * 0.8f), w * 0.8f, Offset(w * 0.2f, h * 0.18f))
    drawCircle(Brush.radialGradient(listOf(Color(0xFF8B5CF6).copy(alpha = 0.14f), Color.Transparent), Offset(w * 0.9f, h * 0.3f), w * 0.7f), w * 0.7f, Offset(w * 0.9f, h * 0.3f))
    // Звёзды мерцают
    for (s in skyStars) {
        val a = 0.3f + 0.5f * (0.5f + 0.5f * sin(t * 2f + s[3]))
        drawCircle(Color.White.copy(alpha = a), s[2] * density * 0.7f, Offset(s[0] * w, s[1] * h))
    }
    // Гирлянда: провисающий провод сверху и огоньки, которые перемигиваются
    val sag = h * 0.05f
    val top = h * 0.055f
    val wire = Path().apply {
        moveTo(-w * 0.05f, top)
        quadraticTo(w * 0.25f, top + sag * 2f, w * 0.5f, top)
        quadraticTo(w * 0.75f, top + sag * 2f, w * 1.05f, top)
    }
    drawPath(wire, Color(0xFF0B1022), style = androidx.compose.ui.graphics.drawscope.Stroke(1.6f * density))
    val bulbs = 18
    for (i in 0 until bulbs) {
        val f = (i + 0.5f) / bulbs
        // Точка на одной из двух дуг: y = top + sag * 4u(1−u)
        val u = (f * 2f) % 1f
        val x = w * f
        val y = top + sag * 4f * u * (1f - u) + 4f * density
        val c = bulbColors[i % bulbColors.size]
        val on = 0.55f + 0.45f * (0.5f + 0.5f * sin(t * 3f + i * 1.7f))
        drawCircle(Brush.radialGradient(listOf(c.copy(alpha = 0.45f * on), Color.Transparent), Offset(x, y), 16f * density), 16f * density, Offset(x, y))
        drawCircle(c.copy(alpha = 0.6f + 0.4f * on), 3.4f * density, Offset(x, y))
    }
    // Снежные холмы и ёлки внизу
    val hill1 = Path().apply {
        moveTo(0f, h * 0.86f)
        quadraticTo(w * 0.3f, h * 0.8f, w * 0.62f, h * 0.87f)
        quadraticTo(w * 0.85f, h * 0.91f, w, h * 0.85f)
        lineTo(w, h); lineTo(0f, h); close()
    }
    fun tree(cx: Float, base: Float, s: Float, c: Color) {
        val tp = Path().apply {
            moveTo(cx, base - s * 1.6f)
            lineTo(cx + s * 0.45f, base - s * 0.9f); lineTo(cx + s * 0.22f, base - s * 0.9f)
            lineTo(cx + s * 0.62f, base - s * 0.25f); lineTo(cx + s * 0.3f, base - s * 0.25f)
            lineTo(cx + s * 0.75f, base + s * 0.35f); lineTo(cx - s * 0.75f, base + s * 0.35f)
            lineTo(cx - s * 0.3f, base - s * 0.25f); lineTo(cx - s * 0.62f, base - s * 0.25f)
            lineTo(cx - s * 0.22f, base - s * 0.9f); lineTo(cx - s * 0.45f, base - s * 0.9f); close()
        }
        drawPath(tp, c)
    }
    val far = Color(0xFF0E2148)
    tree(w * 0.12f, h * 0.815f, w * 0.07f, far)
    tree(w * 0.24f, h * 0.805f, w * 0.05f, far)
    tree(w * 0.8f, h * 0.83f, w * 0.08f, far)
    tree(w * 0.92f, h * 0.815f, w * 0.055f, far)
    drawPath(hill1, Brush.verticalGradient(listOf(Color(0xFFCFDDF3), Color(0xFF8FA8D0)), h * 0.8f, h))
    val near = Color(0xFF0B3B2E)
    tree(w * 0.07f, h * 0.93f, w * 0.1f, near)
    tree(w * 0.9f, h * 0.94f, w * 0.12f, near)
    // Звезда на большой ёлке
    drawCircle(Brush.radialGradient(listOf(Color(0xFFF4C95D).copy(alpha = 0.6f), Color.Transparent), Offset(w * 0.9f, h * 0.94f - w * 0.192f), 14f * density), 14f * density, Offset(w * 0.9f, h * 0.94f - w * 0.192f))
    drawCircle(Color(0xFFF4C95D), 3f * density, Offset(w * 0.9f, h * 0.94f - w * 0.192f))
    // Снег: падает и покачивается
    for (f in flakes) {
        val y = ((f[1] + t * f[3]) % 1f) * h
        val x = (f[0] * w + sin(t * 0.8f + f[4]) * 14f * density + w) % w
        drawCircle(Color.White.copy(alpha = 0.75f), f[2] * density, Offset(x, y))
    }
}

/** Значок для списка дизайнов. */
internal val newYearPreview = Brush.verticalGradient(listOf(Color(0xFF13285A), Color(0xFF0A1630), Color(0xFFDCE8FA)))
