package com.aisim.game

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.delay

enum class Section(val title: String, val icon: ImageVector) {
    Dashboard("Главная", Icons.Outlined.Dashboard), Company("Компания", Icons.Outlined.Groups), Premises("Помещения", Icons.Outlined.Business),
    Hardware("Оборудование", Icons.Outlined.Memory), DataCenters("Дата-центры", Icons.Outlined.Dns), Research("Исследования", Icons.Outlined.Science),
    Models("Модели", Icons.Outlined.Psychology), Datasets("Датасеты", Icons.Outlined.Storage), Benchmarks("Бенчмарки", Icons.Outlined.Leaderboard),
    Api("API и веса", Icons.Outlined.Api), Finance("Финансы", Icons.Outlined.AccountBalance), Exchange("Биржа", Icons.Outlined.ShowChart),
    Competitors("Конкуренты", Icons.Outlined.Domain), Contacts("Контакты", Icons.Outlined.Handshake), Events("События", Icons.Outlined.Newspaper),
    Settings("Настройки", Icons.Outlined.Settings)
}

@Composable
fun GameScreen(gc: GameController) {
    var section by remember { mutableStateOf(Section.Dashboard) }
    Column(Modifier.fillMaxSize().background(Pal.bg)) {
        TopBar(gc)
        HorizontalDivider(color = Pal.line)
        Row(Modifier.fillMaxSize()) {
            LazyColumn(Modifier.width(168.dp).fillMaxHeight().background(Pal.panel).padding(vertical = 6.dp)) {
                items(Section.entries.toList()) { s ->
                    val sel = s == section
                    Row(
                        Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 2.dp).clip(RoundedCornerShape(10.dp))
                            .background(if (sel) Pal.accent.copy(alpha = 0.16f) else Color.Transparent)
                            .clickable { section = s }
                            .padding(horizontal = 10.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(s.icon, contentDescription = null, tint = if (sel) Pal.accent else Pal.dim, modifier = Modifier.size(22.dp))
                        Spacer(Modifier.width(12.dp))
                        Text(s.title, fontSize = 15.sp, color = if (sel) Pal.accent else Pal.text, fontWeight = if (sel) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
                    }
                }
            }
            Box(Modifier.weight(1f).fillMaxHeight()) {
                val scroll = rememberScrollState()
                val scrollable = section != Section.Events
                val pad = Modifier.fillMaxSize().padding(horizontal = 10.dp, vertical = 6.dp)
                Column(if (scrollable) Modifier.fillMaxSize().verticalScroll(scroll).padding(horizontal = 10.dp, vertical = 6.dp) else pad) {
                    Text(section.title, fontSize = 22.sp, fontWeight = FontWeight.Bold, color = Pal.text, modifier = Modifier.padding(start = 6.dp, top = 6.dp, bottom = 4.dp))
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
                    Spacer(Modifier.height(24.dp))
                }
                gc.message?.let { msg ->
                    LaunchedEffect(msg) { delay(4000); if (gc.message == msg) gc.message = null }
                    Box(Modifier.align(Alignment.BottomCenter).padding(16.dp).clip(RoundedCornerShape(12.dp)).background(Pal.text)
                        .clickable { gc.message = null }.padding(horizontal = 18.dp, vertical = 12.dp)) {
                        Text(msg, color = Pal.bg, fontSize = 15.sp)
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
    Row(Modifier.fillMaxWidth().background(Pal.panel).padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        if (cfg != null) Logo(cfg.optString("logo_glyph", "AI"), Color(cfg.optLong("logo_color", 0xFF4F8CFF)), 38)
        Column(Modifier.padding(horizontal = 8.dp).widthIn(max = 170.dp)) {
            Text(cfg?.optString("company") ?: "", color = Pal.text, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(s.optString("date") + " · " + s.optString("premise"), color = Pal.dim, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        // speed segmented control
        Row(Modifier.padding(horizontal = 6.dp).clip(RoundedCornerShape(10.dp)).background(Pal.panel2).padding(3.dp)) {
            SPEEDS.forEach { sp ->
                val sel = gc.speed == sp
                Box(Modifier.clip(RoundedCornerShape(8.dp)).background(if (sel) Pal.accent else Color.Transparent)
                    .clickable { gc.speed = sp }.padding(horizontal = 9.dp, vertical = 6.dp)) {
                    if (sp == 0) Icon(Icons.Outlined.Pause, null, tint = if (sel) Pal.onAccent else Pal.text, modifier = Modifier.size(16.dp))
                    else Text("${sp}x", fontSize = 13.sp, color = if (sel) Pal.onAccent else Pal.text, fontWeight = FontWeight.Medium)
                }
            }
        }
        val profit = s.d("profit_day")
        Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.End) {
            Stat("Деньги", gc.money(s.d("cash")), if (s.d("cash") < 0) Pal.bad else Pal.good)
            Stat("Доход/день", gc.money(s.d("rev_day")))
            Stat("Расход/день", gc.money(s.d("cost_day")))
            Stat("Прибыль/день", gc.money(profit), if (profit >= 0) Pal.good else Pal.bad)
            Stat("Сотрудники", s.optInt("staff").toString())
            Stat("GPU/CPU", s.optInt("devices").toString())
            Stat("Модели", "${s.optInt("models")}" + if (s.optInt("training") > 0) " (+${s.optInt("training")})" else "")
            Stat("Стоимость", gc.money(s.d("valuation")), Pal.violet)
        }
    }
}
