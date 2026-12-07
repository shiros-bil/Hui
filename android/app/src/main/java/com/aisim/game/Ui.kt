package com.aisim.game

import androidx.compose.foundation.Canvas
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp

object Pal {
    val bg = Color(0xFF0E1116)
    val panel = Color(0xFF171B22)
    val panel2 = Color(0xFF1F2530)
    val line = Color(0xFF2A3240)
    val text = Color(0xFFE6EAF0)
    val dim = Color(0xFF8A94A6)
    val accent = Color(0xFF4F8CFF)
    val good = Color(0xFF3DDC97)
    val bad = Color(0xFFFF5C6C)
    val warn = Color(0xFFFFB84D)
    val violet = Color(0xFFB07CFF)
}

val AppColors = darkColorScheme(
    primary = Pal.accent, background = Pal.bg, surface = Pal.panel, onSurface = Pal.text, onBackground = Pal.text,
    surfaceVariant = Pal.panel2, outline = Pal.line, error = Pal.bad,
)

@Composable
fun Panel(title: String? = null, modifier: Modifier = Modifier, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier
            .fillMaxWidth()
            .padding(4.dp)
            .background(Pal.panel, RoundedCornerShape(10.dp))
            .border(1.dp, Pal.line, RoundedCornerShape(10.dp))
            .padding(10.dp)
    ) {
        if (title != null) Text(title, color = Pal.text, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, modifier = Modifier.padding(bottom = 6.dp))
        content()
    }
}

@Composable
fun Stat(label: String, value: String, color: Color = Pal.text, modifier: Modifier = Modifier) {
    Column(modifier.padding(horizontal = 6.dp, vertical = 2.dp)) {
        Text(label, color = Pal.dim, fontSize = 10.sp, maxLines = 1)
        Text(value, color = color, fontSize = 13.sp, fontWeight = FontWeight.SemiBold, maxLines = 1)
    }
}

@Composable
fun KV(k: String, v: String, color: Color = Pal.text) {
    Row(Modifier.fillMaxWidth().padding(vertical = 1.dp)) {
        Text(k, color = Pal.dim, fontSize = 12.sp, modifier = Modifier.weight(1f))
        Text(v, color = color, fontSize = 12.sp, modifier = Modifier.weight(1.3f))
    }
}

@Composable
fun Btn(text: String, enabled: Boolean = true, color: Color = Pal.accent, onClick: () -> Unit) {
    Button(
        onClick = onClick, enabled = enabled,
        colors = ButtonDefaults.buttonColors(containerColor = color, contentColor = Color.White),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
        modifier = Modifier.padding(2.dp).heightIn(min = 32.dp),
        shape = RoundedCornerShape(8.dp),
    ) { Text(text, fontSize = 12.sp) }
}

@Composable
fun Chip(text: String, selected: Boolean, onClick: () -> Unit) {
    Box(
        Modifier
            .padding(2.dp)
            .background(if (selected) Pal.accent else Pal.panel2, RoundedCornerShape(14.dp))
            .clickable(onClick = onClick)
            .padding(horizontal = 10.dp, vertical = 5.dp)
    ) { Text(text, fontSize = 12.sp, color = if (selected) Color.White else Pal.text) }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun <T> Choice(label: String, options: List<Pair<T, String>>, value: T, onChange: (T) -> Unit) {
    Column(Modifier.padding(vertical = 3.dp)) {
        Text(label, color = Pal.dim, fontSize = 11.sp)
        FlowRow { options.forEach { (v, n) -> Chip(n, v == value) { onChange(v) } } }
    }
}

@Composable
fun NumField(label: String, value: Double, modifier: Modifier = Modifier, onChange: (Double) -> Unit) {
    var text by remember(value) { mutableStateOf(trimNum(value)) }
    OutlinedTextField(
        value = text,
        onValueChange = { t -> text = t; t.replace(',', '.').toDoubleOrNull()?.let(onChange) },
        label = { Text(label, fontSize = 11.sp) },
        singleLine = true,
        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
        textStyle = LocalTextStyle.current.copy(fontSize = 13.sp),
        modifier = modifier.padding(2.dp).widthIn(min = 120.dp),
    )
}

@Composable
fun TextIn(label: String, value: String, modifier: Modifier = Modifier, onChange: (String) -> Unit) {
    OutlinedTextField(value = value, onValueChange = onChange, label = { Text(label, fontSize = 11.sp) }, singleLine = true,
        textStyle = LocalTextStyle.current.copy(fontSize = 13.sp), modifier = modifier.padding(2.dp))
}

@Composable
fun Toggle(label: String, value: Boolean, onChange: (Boolean) -> Unit) {
    Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(2.dp)) {
        Switch(checked = value, onCheckedChange = onChange)
        Spacer(Modifier.width(6.dp))
        Text(label, fontSize = 12.sp, color = Pal.text)
    }
}

fun trimNum(v: Double): String = if (v == Math.floor(v) && kotlin.math.abs(v) < 1e15) v.toLong().toString() else v.toString()

/** Simple line chart; multiple series supported. */
@Composable
fun LineChart(series: List<Pair<List<Double>, Color>>, modifier: Modifier = Modifier.fillMaxWidth().height(140.dp), zeroLine: Boolean = true) {
    Canvas(modifier.background(Pal.panel2, RoundedCornerShape(8.dp)).padding(6.dp)) {
        val all = series.flatMap { it.first }
        if (all.size < 2) return@Canvas
        var mn = all.min(); var mx = all.max()
        if (zeroLine) { mn = minOf(mn, 0.0); mx = maxOf(mx, 0.0) }
        if (mx - mn < 1e-9) { mx += 1; mn -= 1 }
        fun y(v: Double) = (size.height * (1 - (v - mn) / (mx - mn))).toFloat()
        if (zeroLine) drawLine(Pal.line, Offset(0f, y(0.0)), Offset(size.width, y(0.0)), 1f)
        series.forEach { (pts, c) ->
            if (pts.size < 2) return@forEach
            val p = Path()
            pts.forEachIndexed { i, v ->
                val x = size.width * i / (pts.size - 1)
                if (i == 0) p.moveTo(x, y(v)) else p.lineTo(x, y(v))
            }
            drawPath(p, c, style = Stroke(width = 2.5f))
        }
    }
}

@Composable
fun Bar(frac: Double, color: Color = Pal.accent, modifier: Modifier = Modifier.fillMaxWidth().height(8.dp)) {
    Box(modifier.background(Pal.panel2, RoundedCornerShape(4.dp))) {
        Box(Modifier.fillMaxWidth(frac.coerceIn(0.0, 1.0).toFloat()).fillMaxHeight().background(color, RoundedCornerShape(4.dp)))
    }
}

@Composable
fun Dim(text: String) = Text(text, color = Pal.dim, fontSize = 11.sp)

@Composable
fun H(text: String) = Text(text, color = Pal.text, fontSize = 14.sp, fontWeight = FontWeight.SemiBold, modifier = Modifier.padding(vertical = 4.dp))
