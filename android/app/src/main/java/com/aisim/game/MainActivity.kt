package com.aisim.game

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import org.json.JSONObject

class MainActivity : ComponentActivity() {
    private lateinit var gc: GameController

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        gc = GameController(applicationContext, lifecycleScope)
        // Fullscreen: hide status/navigation bars (swipe to show), content never goes under the cutout.
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
        setContent {
            val base = LocalDensity.current
            CompositionLocalProvider(LocalDensity provides Density(base.density * gc.uiScale, base.fontScale)) {
                MaterialTheme(colorScheme = appColors()) {
                    Surface(Modifier.fillMaxSize(), color = Pal.bg) {
                      Box(Modifier.fillMaxSize().displayCutoutPadding()) {
                        if (gc.inGame) GameScreen(gc) else MenuScreen(gc)
                      }
                    }
                }
            }
        }
    }

    override fun onPause() {
        super.onPause()
        if (gc.inGame) { gc.speed = 0; gc.save("auto") }
    }
}

@Composable
fun MenuScreen(gc: GameController) {
    var newGame by remember { mutableStateOf(false) }
    var showLoad by remember { mutableStateOf(false) }
    if (newGame) { NewGameScreen(gc) { newGame = false }; return }
    val slots = listOf("auto", "1", "2", "3", "4", "5").mapNotNull { sl -> gc.slotInfo(sl)?.let { sl to it } }
    val ctx = androidx.compose.ui.platform.LocalContext.current
    Row(Modifier.fillMaxSize().padding(horizontal = 32.dp, vertical = 20.dp), verticalAlignment = Alignment.CenterVertically) {
        Column(Modifier.weight(1f).fillMaxHeight().verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.Center) {
            Text("AI Industry", color = Pal.text, fontSize = 36.sp, fontWeight = FontWeight.Bold)
            Text("Simulator", color = Pal.accent, fontSize = 36.sp, fontWeight = FontWeight.Bold)
            Spacer(Modifier.height(6.dp))
            Text("От гаража в 1990 году до глобальной ИИ-корпорации", color = Pal.dim, fontSize = 15.sp)
            Spacer(Modifier.height(24.dp))
            val auto = slots.firstOrNull { it.first == "auto" }
            if (auto != null) MenuButton("Продолжить", auto.second, primary = true) { gc.load("auto") }
            MenuButton("Новая игра", "Выбрать год, страну и стартовый капитал", primary = auto == null) { newGame = true }
            if (slots.any { it.first != "auto" }) MenuButton("Загрузить", "${slots.count { it.first != "auto" }} сохранений") { showLoad = !showLoad }
            if (showLoad) slots.filter { it.first != "auto" }.forEach { (sl, info) ->
                Row(Modifier.widthIn(max = 420.dp).padding(start = 12.dp, top = 2.dp).clip(RoundedCornerShape(10.dp)).background(Pal.panel).clickable { gc.load(sl) }.padding(12.dp)) {
                    Text("Слот $sl", color = Pal.text, fontSize = 14.sp, modifier = Modifier.width(70.dp))
                    Text(info, color = Pal.dim, fontSize = 14.sp)
                }
            }
            MenuButton(if (Pal.dark) "Светлая тема" else "Тёмная тема", null) { gc.setDark(!Pal.dark) }
            gc.message?.let { Text(it, color = Pal.warn, fontSize = 14.sp, modifier = Modifier.padding(top = 8.dp)) }
        }
        if (hasImage(ctx, "pr_garage")) Box(Modifier.weight(1f).fillMaxHeight().padding(start = 24.dp).clip(RoundedCornerShape(20.dp))) {
            Picture("pr_garage", Modifier.fillMaxSize())
        } else Box(Modifier.weight(0.8f).fillMaxHeight().padding(start = 24.dp).clip(RoundedCornerShape(20.dp)).background(Pal.panel), contentAlignment = Alignment.Center) {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text("1990 → 2026+", color = Pal.accent, fontSize = 28.sp, fontWeight = FontWeight.Bold)
                Spacer(Modifier.height(8.dp))
                listOf("Подработка и контракты", "249 технологий", "Модели, API и открытые веса", "Инвесторы, IPO и реальные конкуренты").forEach {
                    Text(it, color = Pal.dim, fontSize = 15.sp, modifier = Modifier.padding(2.dp))
                }
            }
        }
    }
}

@Composable
fun MenuButton(title: String, sub: String?, primary: Boolean = false, onClick: () -> Unit) {
    Column(
        Modifier.widthIn(min = 300.dp, max = 420.dp).padding(vertical = 5.dp).clip(RoundedCornerShape(14.dp))
            .background(if (primary) Pal.accent else Pal.panel).clickable(onClick = onClick).padding(horizontal = 18.dp, vertical = 12.dp)
    ) {
        Text(title, color = if (primary) Pal.onAccent else Pal.text, fontSize = 17.sp, fontWeight = FontWeight.SemiBold)
        if (sub != null) Text(sub, color = if (primary) Pal.onAccent.copy(alpha = 0.8f) else Pal.dim, fontSize = 13.sp)
    }
}

@Composable
fun NewGameScreen(gc: GameController, back: () -> Unit) {
    val countries = remember { JSONObject(Core.staticData()).getJSONArray("countries").objs() }
    var company by remember { mutableStateOf("Garage Intelligence") }
    var founder by remember { mutableStateOf("Алекс Иванов") }
    var glyph by remember { mutableStateOf("GI") }
    var color by remember { mutableStateOf(0xFF4F8CFF) }
    var country by remember { mutableStateOf("US") }
    var year by remember { mutableIntStateOf(1990) }
    var capital by remember { mutableDoubleStateOf(10_000.0) }
    var difficulty by remember { mutableIntStateOf(1) }
    var economy by remember { mutableStateOf("normal") }
    var bonus by remember { mutableStateOf("none") }
    var startSpeed by remember { mutableIntStateOf(1) }
    val colors = listOf(0xFF4F8CFF, 0xFF3DDC97, 0xFFFF5C6C, 0xFFFFB84D, 0xFFB07CFF, 0xFF2EC5D3, 0xFFEEEEEE)

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp)) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Btn("← Назад", color = Pal.panel2) { back() }
            Text("Новая компания", fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Pal.text, modifier = Modifier.padding(start = 12.dp))
        }
        Row {
            Column(Modifier.weight(1f)) {
                Panel("Компания") {
                    TextIn("Название компании", company) { company = it }
                    TextIn("Имя основателя", founder) { founder = it }
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        TextIn("Логотип (1–3 символа)", glyph, Modifier.width(180.dp)) { glyph = it.take(3) }
                        Logo(glyph, Color(color), 48)
                    }
                    Row { colors.forEach { c -> Box(Modifier.padding(3.dp).size(26.dp).background(Color(c), RoundedCornerShape(13.dp)).clickableNoRipple { color = c }) } }
                    Choice("Страна регистрации (налог / цена электроэнергии)", countries.map { it.getString("id") to it.getString("name") }, country) { country = it }
                }
            }
            Column(Modifier.weight(1f)) {
                Panel("Старт") {
                    Text("Год начала: $year", color = Pal.text)
                    Slider(value = year.toFloat(), onValueChange = { year = it.toInt() }, valueRange = 1990f..2026f, steps = 35)
                    Dim(eraHint(year))
                    Choice("Начальный капитал", listOf(1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 5e9).map { it to gc.money(it) }, capital) { capital = it }
                    NumField("Своя сумма, $", capital) { capital = it.coerceIn(0.0, 1e13) }
                    Choice("Сложность", listOf(0 to "Лёгкая", 1 to "Нормальная", 2 to "Сложная", 3 to "Хардкор"), difficulty) { difficulty = it }
                    Choice("Экономическая ситуация", listOf("boom" to "Бум", "normal" to "Стабильность", "recession" to "Рецессия"), economy) { economy = it }
                    Choice("Бонус / ограничение", listOf("none" to "Нет", "grant" to "Грант", "angel" to "Бизнес-ангел", "talent" to "Звёздный учёный",
                        "loan" to "Стартовый кредит", "cheap_power" to "Дешёвая энергия", "bad_credit" to "Плохая кредитная история"), bonus) { bonus = it }
                    Choice("Скорость времени", SPEEDS.drop(1).map { it to "${it}x" }, startSpeed) { startSpeed = it }
                }
            }
        }
        Dim("Игра всегда начинается в гараже. Капитал влияет на оборудование и возможности, но не отменяет начальный этап.")
        Btn("Основать компанию", color = Pal.good) {
            val cfg = JSONObject().put("company", company).put("founder", founder).put("logo_glyph", glyph).put("logo_color", color)
                .put("country", country).put("start_year", year).put("capital", capital).put("difficulty", difficulty)
                .put("economy", economy).put("bonus", bonus).put("seed", System.currentTimeMillis() and 0xFFFFFFF)
            gc.newGame(cfg)
            gc.speed = startSpeed
        }
    }
}

fun eraHint(y: Int) = when {
    y < 1997 -> "Эпоха ранних вычислений: CPU, экспертные системы, первые нейросети."
    y < 2007 -> "Развитие интернета. GPU ещё не программируемы для общих вычислений (CUDA — 2007)."
    y < 2012 -> "GPGPU и CUDA. Скоро — глубокое обучение."
    y < 2017 -> "Эпоха глубокого обучения (AlexNet, 2012)."
    y < 2020 -> "Transformer (2017), BERT, GPT-2."
    y < 2023 -> "Бум генеративного ИИ: GPT-3, диффузионные модели."
    else -> "Крупные языковые модели, гонка вычислений, H100/B200."
}

@Composable
fun Logo(glyph: String, color: Color, size: Int) {
    Box(Modifier.padding(4.dp).size(size.dp).background(color, RoundedCornerShape((size / 4).dp)), contentAlignment = Alignment.Center) {
        Text(glyph, color = Color.Black, fontWeight = FontWeight.Black, fontSize = (size / 2.6).sp)
    }
}

fun Modifier.clickableNoRipple(onClick: () -> Unit): Modifier = this.clickable(onClick = onClick)
