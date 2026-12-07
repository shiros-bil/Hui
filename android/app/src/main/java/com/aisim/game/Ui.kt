package com.aisim.game

import android.content.Context
import android.graphics.BitmapFactory
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

/** Palette with a soft dark theme (default) and a light theme. Reads are snapshot-aware, so switching recomposes. */
object Pal {
    var dark by mutableStateOf(true)
    val bg get() = if (dark) Color(0xFF15181E) else Color(0xFFF3F5F8)
    val panel get() = if (dark) Color(0xFF1E222A) else Color(0xFFFFFFFF)
    val panel2 get() = if (dark) Color(0xFF282D37) else Color(0xFFEDF0F4)
    val line get() = if (dark) Color(0xFF323845) else Color(0xFFDDE2E9)
    val text get() = if (dark) Color(0xFFDCE1E8) else Color(0xFF1D2430)
    val dim get() = if (dark) Color(0xFF9099A8) else Color(0xFF667085)
    val accent get() = if (dark) Color(0xFF6C9EF8) else Color(0xFF2F6FE4)
    val good get() = if (dark) Color(0xFF5CC89A) else Color(0xFF1E9E66)
    val bad get() = if (dark) Color(0xFFE8737E) else Color(0xFFD23C4B)
    val warn get() = if (dark) Color(0xFFE6B467) else Color(0xFFB7791F)
    val violet get() = if (dark) Color(0xFFA98BEA) else Color(0xFF7448D6)
    val onAccent = Color.White
}

@Composable
fun appColors() = if (Pal.dark) darkColorScheme(
    primary = Pal.accent, background = Pal.bg, surface = Pal.panel, onSurface = Pal.text, onBackground = Pal.text,
    surfaceVariant = Pal.panel2, onSurfaceVariant = Pal.dim, outline = Pal.line, error = Pal.bad,
) else lightColorScheme(
    primary = Pal.accent, background = Pal.bg, surface = Pal.panel, onSurface = Pal.text, onBackground = Pal.text,
    surfaceVariant = Pal.panel2, onSurfaceVariant = Pal.dim, outline = Pal.line, error = Pal.bad,
)

private val CardShape = RoundedCornerShape(14.dp)

@Composable
fun Panel(title: String? = null, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .padding(5.dp)
            .background(Pal.panel, CardShape)
            .border(1.dp, Pal.line, CardShape)
            .padding(horizontal = 14.dp, vertical = 12.dp)
    ) {
        if (title != null) Text(title, color = Pal.text, fontWeight = FontWeight.SemiBold, fontSize = 16.sp, modifier = Modifier.padding(bottom = 8.dp))
        content()
    }
}

/** KPI tile used on the dashboard and top bar. */
@Composable
fun Stat(label: String, value: String, color: Color = Pal.text, modifier: Modifier = Modifier) {
    Column(modifier.padding(horizontal = 8.dp, vertical = 2.dp)) {
        Text(label, color = Pal.dim, fontSize = 11.sp, maxLines = 1)
        Text(value, color = color, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
    }
}

@Composable
fun Kpi(label: String, value: String, color: Color = Pal.text, modifier: Modifier = Modifier) {
    Column(modifier.padding(5.dp).background(Pal.panel, CardShape).border(1.dp, Pal.line, CardShape).padding(horizontal = 14.dp, vertical = 10.dp)) {
        Text(label, color = Pal.dim, fontSize = 12.sp, maxLines = 1)
        Spacer(Modifier.height(2.dp))
        Text(value, color = color, fontSize = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
fun KV(k: String, v: String, color: Color = Pal.text) {
    Row(Modifier.fillMaxWidth().padding(vertical = 3.dp)) {
        Text(k, color = Pal.dim, fontSize = 14.sp, modifier = Modifier.weight(1f))
        Text(v, color = color, fontSize = 14.sp, modifier = Modifier.weight(1.3f))
    }
}

@Composable
fun Btn(text: String, enabled: Boolean = true, color: Color = Pal.accent, onClick: () -> Unit) {
    val secondary = color == Pal.panel2
    Button(
        onClick = onClick, enabled = enabled,
        colors = ButtonDefaults.buttonColors(containerColor = color, contentColor = if (secondary) Pal.text else Pal.onAccent,
            disabledContainerColor = Pal.panel2, disabledContentColor = Pal.dim),
        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
        modifier = Modifier.padding(3.dp).heightIn(min = 38.dp),
        shape = RoundedCornerShape(10.dp),
        elevation = null,
    ) { Text(text, fontSize = 14.sp, fontWeight = FontWeight.Medium) }
}

@Composable
fun Chip(text: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        Modifier
            .padding(3.dp)
            .clip(RoundedCornerShape(18.dp))
            .background(if (selected) Pal.accent else Pal.panel2)
            .border(1.dp, if (selected) Pal.accent else Pal.line, RoundedCornerShape(18.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 7.dp)
    ) { Text(text, fontSize = 14.sp, color = if (selected) Pal.onAccent else Pal.text) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun <T> Choice(label: String, options: List<Pair<T, String>>, value: T, onChange: (T) -> Unit) {
    Column(Modifier.padding(vertical = 5.dp)) {
        Text(label, color = Pal.dim, fontSize = 13.sp, modifier = Modifier.padding(bottom = 2.dp))
        FlowRow { options.forEach { (v, n) -> Chip(n, v == value) { onChange(v) } } }
    }
}

@Composable
private fun fieldColors() = OutlinedTextFieldDefaults.colors(
    focusedBorderColor = Pal.accent, unfocusedBorderColor = Pal.line, focusedLabelColor = Pal.accent, unfocusedLabelColor = Pal.dim,
    focusedTextColor = Pal.text, unfocusedTextColor = Pal.text, cursorColor = Pal.accent,
)

@Composable
fun NumField(label: String, value: Double, modifier: Modifier = Modifier, onChange: (Double) -> Unit) {
    var text by remember(value) { mutableStateOf(trimNum(value)) }
    OutlinedTextField(
        value = text,
        onValueChange = { t -> text = t; t.replace(',', '.').toDoubleOrNull()?.let(onChange) },
        label = { Text(label, fontSize = 13.sp) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        textStyle = LocalTextStyle.current.copy(fontSize = 15.sp),
        colors = fieldColors(),
        shape = RoundedCornerShape(10.dp),
        modifier = modifier.padding(3.dp).widthIn(min = 130.dp),
    )
}

@Composable
fun TextIn(label: String, value: String, modifier: Modifier = Modifier, onChange: (String) -> Unit) {
    OutlinedTextField(value = value, onValueChange = onChange, label = { Text(label, fontSize = 13.sp) }, singleLine = true,
        textStyle = LocalTextStyle.current.copy(fontSize = 15.sp), colors = fieldColors(), shape = RoundedCornerShape(10.dp),
        modifier = modifier.padding(3.dp))
}

@Composable
fun Toggle(label: String, value: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 3.dp, horizontal = 2.dp)) {
        Switch(checked = value, onCheckedChange = onChange, colors = SwitchDefaults.colors(checkedTrackColor = Pal.accent))
        Spacer(Modifier.width(10.dp))
        Text(label, fontSize = 14.sp, color = Pal.text)
    }
}

fun trimNum(v: Double): String = if (v == Math.floor(v) && kotlin.math.abs(v) < 1e15) v.toLong().toString() else v.toString()

/** Line chart; multiple series supported. */
@Composable
fun LineChart(series: List<Pair<List<Double>, Color>>, modifier: Modifier = Modifier.fillMaxWidth().height(160.dp), zeroLine: Boolean = true) {
    val grid = Pal.line
    Canvas(modifier.clip(RoundedCornerShape(10.dp)).background(Pal.panel2).padding(10.dp)) {
        for (i in 1..3) drawLine(grid, Offset(0f, size.height * i / 4), Offset(size.width, size.height * i / 4), 1f)
        val all = series.flatMap { it.first }
        if (all.size < 2) return@Canvas
        var mn = all.min(); var mx = all.max()
        if (zeroLine) { mn = minOf(mn, 0.0); mx = maxOf(mx, 0.0) }
        if (mx - mn < 1e-9) { mx += 1; mn -= 1 }
        fun y(v: Double) = (size.height * (1 - (v - mn) / (mx - mn))).toFloat()
        if (zeroLine) drawLine(grid, Offset(0f, y(0.0)), Offset(size.width, y(0.0)), 2f)
        series.forEach { (pts, c) ->
            if (pts.size < 2) return@forEach
            val p = Path(); val fill = Path()
            pts.forEachIndexed { i, v ->
                val x = size.width * i / (pts.size - 1)
                if (i == 0) { p.moveTo(x, y(v)); fill.moveTo(x, size.height); fill.lineTo(x, y(v)) } else { p.lineTo(x, y(v)); fill.lineTo(x, y(v)) }
            }
            fill.lineTo(size.width, size.height); fill.close()
            drawPath(fill, Brush.verticalGradient(listOf(c.copy(alpha = 0.22f), Color.Transparent)))
            drawPath(p, c, style = Stroke(width = 3.5f))
        }
    }
}

@Composable
fun Bar(frac: Double, color: Color = Pal.accent, modifier: Modifier = Modifier.fillMaxWidth().height(8.dp)) {
    Box(modifier.clip(RoundedCornerShape(4.dp)).background(Pal.panel2)) {
        Box(Modifier.fillMaxWidth(frac.coerceIn(0.0, 1.0).toFloat()).fillMaxHeight().clip(RoundedCornerShape(4.dp)).background(color))
    }
}

@Composable
fun Dim(text: String) = Text(text, color = Pal.dim, fontSize = 13.sp, lineHeight = 18.sp, modifier = Modifier.padding(vertical = 1.dp))

@Composable
fun H(text: String) = Text(text, color = Pal.text, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(top = 8.dp, bottom = 4.dp))

// ---------------------------------------------------------------- bundled images (Wikimedia Commons, with credits)
object Images {
    private val cache = HashMap<String, ImageBitmap?>()
    private var credits: JSONObject? = null

    fun credits(ctx: Context): JSONObject {
        credits?.let { return it }
        val j = try { JSONObject(ctx.assets.open("img/credits.json").bufferedReader().readText()) } catch (e: Exception) { JSONObject() }
        credits = j
        return j
    }

    fun bitmap(ctx: Context, key: String): ImageBitmap? = cache.getOrPut(key) {
        val c = credits(ctx).optJSONObject(key) ?: return@getOrPut null
        try {
            ctx.assets.open("img/" + c.getString("asset")).use { BitmapFactory.decodeStream(it)?.asImageBitmap() }
        } catch (e: Exception) { null }
    }
}

/** Shows a bundled image with author/license attribution. Renders nothing if the image is absent. */
@Composable
fun Picture(key: String, modifier: Modifier = Modifier, fit: ContentScale = ContentScale.Crop, credit: Boolean = true, bgWhite: Boolean = false) {
    val ctx = LocalContext.current
    val bmp = remember(key) { Images.bitmap(ctx, key) } ?: return
    val c = remember(key) { Images.credits(ctx).optJSONObject(key) }
    Column(modifier) {
        Image(bmp, contentDescription = null, contentScale = fit,
            modifier = Modifier.fillMaxWidth().weight(1f, fill = true).clip(RoundedCornerShape(10.dp)).background(if (bgWhite) Color.White else Pal.panel2).padding(if (bgWhite) 6.dp else 0.dp))
        if (credit && c != null) Text("${c.optString("author").take(60)} · ${c.optString("license")} · Wikimedia Commons",
            color = Pal.dim, fontSize = 10.sp, maxLines = 1, overflow = TextOverflow.Ellipsis, modifier = Modifier.padding(top = 2.dp))
    }
}

fun hasImage(ctx: Context, key: String) = Images.credits(ctx).has(key)
