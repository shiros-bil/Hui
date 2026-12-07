package com.aisim.game

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

enum class Section(val title: String, val icon: String) {
    Dashboard("Главная", "◉"), Company("Компания", "👥"), Premises("Помещения", "🏠"), Hardware("Оборудование", "▦"),
    DataCenters("Дата-центры", "⚡"), Research("Исследования", "🔬"), Models("Создание моделей", "🧠"), Datasets("Датасеты", "🗄"),
    Benchmarks("Бенчмарки", "📊"), Api("API и веса", "⇄"), Finance("Финансы", "💰"), Exchange("Биржа", "📈"),
    Competitors("Конкуренты", "🏢"), Contacts("Контакты", "🤝"), Events("События", "📰"), Settings("Настройки", "⚙")
}

@Composable
fun GameScreen(gc: GameController) {
    var section by remember { mutableStateOf(Section.Dashboard) }
    Column(Modifier.fillMaxSize()) {
        TopBar(gc)
        Row(Modifier.fillMaxSize()) {
            LazyColumn(Modifier.width(132.dp).fillMaxHeight().background(Pal.panel)) {
                items(Section.entries.toList()) { s ->
                    Row(
                        Modifier.fillMaxWidth().clickable { section = s }
                            .background(if (s == section) Pal.panel2 else Color.Transparent)
                            .padding(horizontal = 8.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(s.icon, fontSize = 13.sp, modifier = Modifier.width(22.dp))
                        Text(s.title, fontSize = 12.sp, color = if (s == section) Pal.accent else Pal.text, maxLines = 1)
                    }
                }
            }
            Box(Modifier.weight(1f).fillMaxHeight()) {
                val scroll = rememberScrollState()
                val scrollable = section != Section.Events
                Column(if (scrollable) Modifier.fillMaxSize().verticalScroll(scroll).padding(6.dp) else Modifier.fillMaxSize().padding(6.dp)) {
                    when (section) {
                        Section.Dashboard -> DashboardSection(gc)
                        Section.Company -> CompanySection(gc)
                        Section.Premises -> PremisesSection(gc)
                        Section.Hardware -> HardwareSection(gc)
                        Section.DataCenters -> DataCentersSection(gc)
                        Section.Research -> ResearchSection(gc)
                        Section.Models -> ModelBuilderSection(gc)
                        Section.Datasets -> DatasetsSection(gc)
                        Section.Benchmarks -> BenchmarksSection(gc)
                        Section.Api -> ApiSection(gc)
                        Section.Finance -> FinanceSection(gc)
                        Section.Exchange -> ExchangeSection(gc)
                        Section.Competitors -> CompetitorsSection(gc)
                        Section.Contacts -> ContactsSection(gc)
                        Section.Events -> EventsSection(gc)
                        Section.Settings -> SettingsSection(gc)
                    }
                }
                gc.message?.let { msg ->
                    LaunchedEffect(msg) { delay(3500); if (gc.message == msg) gc.message = null }
                    Box(Modifier.align(Alignment.BottomCenter).padding(12.dp).background(Pal.panel2, RoundedCornerShape(10.dp))
                        .clickable { gc.message = null }.padding(12.dp)) {
                        Text(msg, color = Pal.text, fontSize = 13.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun TopBar(gc: GameController) {
    val s = gc.summary
    val cfg = gc.state.optJSONObject("cfg")
    Row(Modifier.fillMaxWidth().background(Pal.panel).padding(horizontal = 6.dp, vertical = 3.dp), verticalAlignment = Alignment.CenterVertically) {
        if (cfg != null) Logo(cfg.optString("logo_glyph", "AI"), Color(cfg.optLong("logo_color", 0xFF4F8CFF)), 30)
        Column(Modifier.padding(horizontal = 4.dp)) {
            Text(s.optString("date"), color = Pal.text, fontWeight = FontWeight.Bold, fontSize = 15.sp)
            Text(s.optString("premise"), color = Pal.dim, fontSize = 10.sp)
        }
        Row(Modifier.padding(horizontal = 4.dp)) {
            SPEEDS.forEach { sp ->
                Box(Modifier.padding(1.dp).background(if (gc.speed == sp) Pal.accent else Pal.panel2, RoundedCornerShape(6.dp))
                    .clickable { gc.speed = sp }.padding(horizontal = 6.dp, vertical = 4.dp)) {
                    Text(if (sp == 0) "❚❚" else "${sp}x", fontSize = 11.sp, color = Color.White)
                }
            }
        }
        val profit = s.d("profit_day")
        Row(Modifier.weight(1f)) {
            Stat("Деньги", gc.money(s.d("cash")), if (s.d("cash") < 0) Pal.bad else Pal.good)
            Stat("Доход/день", gc.money(s.d("rev_day")))
            Stat("Расход/день", gc.money(s.d("cost_day")))
            Stat("Прибыль/день", gc.money(profit), if (profit >= 0) Pal.good else Pal.bad)
            Stat("Сотр.", s.optInt("staff").toString())
            Stat("GPU/CPU", s.optInt("devices").toString())
            Stat("Модели", "${s.optInt("models")}" + if (s.optInt("training") > 0) " (+${s.optInt("training")})" else "")
            Stat("Стоимость", gc.money(s.d("valuation")), Pal.violet)
        }
    }
}
