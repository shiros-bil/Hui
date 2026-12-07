package com.aisim.game

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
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

enum class Section(val key: String, val title: String, val icon: ImageVector) {
    Dashboard("dashboard", "Главная", Icons.Outlined.Dashboard), Job("job", "Работа", Icons.Outlined.Work),
    Company("company", "Компания", Icons.Outlined.Groups), Research("research", "Исследования", Icons.Outlined.Science),
    Models("models", "Модели", Icons.Outlined.Psychology), Datasets("datasets", "Датасеты", Icons.Outlined.Storage),
    Hardware("hardware", "Оборудование", Icons.Outlined.Memory), Premises("premises", "Помещения", Icons.Outlined.Business),
    DataCenters("datacenters", "Дата-центры", Icons.Outlined.Dns), Finance("finance", "Финансы", Icons.Outlined.AccountBalance),
    Api("api", "API и продажи", Icons.Outlined.Api), Benchmarks("benchmarks", "Бенчмарки", Icons.Outlined.Leaderboard),
    Exchange("exchange", "Биржа", Icons.Outlined.ShowChart), Competitors("competitors", "Конкуренты", Icons.Outlined.Domain),
    Contacts("contacts", "Контакты", Icons.Outlined.Handshake), Events("events", "События", Icons.Outlined.Newspaper),
    Settings("settings", "Настройки", Icons.Outlined.Settings)
}

@Composable
fun GameScreen(gc: GameController) {
    var section by remember { mutableStateOf(Section.Dashboard) }
    val unlocked = gc.summary.optJSONArray("sections")?.strs()?.toSet() ?: setOf("dashboard", "job", "company", "research", "settings")
    val tabs = Section.entries.filter { it != Section.Settings && it.key in unlocked }
    var seen by remember { mutableStateOf(unlocked) }
    Column(Modifier.fillMaxSize().background(Pal.bg)) {
        TopBar(gc) { section = Section.Settings }
        // top tabs
        Row(Modifier.fillMaxWidth().background(Pal.panel).horizontalScroll(rememberScrollState()).padding(horizontal = 6.dp, vertical = 4.dp)) {
            tabs.forEach { s ->
                val sel = s == section
                val isNew = s.key !in seen
                Row(
                    Modifier.padding(horizontal = 2.dp).clip(RoundedCornerShape(10.dp))
                        .background(if (sel) Pal.accent.copy(alpha = 0.16f) else Color.Transparent)
                        .clickable { section = s; seen = seen + s.key }
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(s.icon, contentDescription = null, tint = if (sel) Pal.accent else Pal.dim, modifier = Modifier.size(19.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(s.title, fontSize = 14.sp, color = if (sel) Pal.accent else Pal.text, fontWeight = if (sel) FontWeight.SemiBold else FontWeight.Normal, maxLines = 1)
                    if (isNew) Box(Modifier.padding(start = 5.dp).size(7.dp).clip(RoundedCornerShape(4.dp)).background(Pal.warn))
                }
            }
            if (tabs.size < 16) Row(Modifier.padding(horizontal = 10.dp, vertical = 8.dp), verticalAlignment = Alignment.CenterVertically) {
                Icon(Icons.Outlined.Lock, null, tint = Pal.dim, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text("ещё ${16 - tabs.size} — в «Исследования → Бизнес»", fontSize = 13.sp, color = Pal.dim, maxLines = 1)
            }
        }
        HorizontalDivider(color = Pal.line)
        Box(Modifier.weight(1f).fillMaxWidth()) {
            val scroll = rememberScrollState()
            val cur = if (section == Section.Settings || section.key in unlocked) section else Section.Dashboard
            val scrollable = cur != Section.Events
            val pad = Modifier.fillMaxSize().padding(horizontal = 14.dp, vertical = 6.dp)
            Column(if (scrollable) Modifier.fillMaxSize().verticalScroll(scroll).padding(horizontal = 14.dp, vertical = 6.dp) else pad) {
                when (cur) {
                    Section.Dashboard -> DashboardSection(gc)
                    Section.Job -> JobSection(gc)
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

@Composable
fun TopBar(gc: GameController, onSettings: () -> Unit) {
    val s = gc.summary
    val cfg = gc.state.optJSONObject("cfg")
    Row(Modifier.fillMaxWidth().background(Pal.panel).padding(horizontal = 10.dp, vertical = 6.dp), verticalAlignment = Alignment.CenterVertically) {
        if (cfg != null) Logo(cfg.optString("logo_glyph", "AI"), Color(cfg.optLong("logo_color", 0xFF4F8CFF)), 34)
        Column(Modifier.padding(horizontal = 8.dp).widthIn(max = 180.dp)) {
            Text(cfg?.optString("company") ?: "", color = Pal.text, fontWeight = FontWeight.SemiBold, fontSize = 15.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(s.optString("date"), color = Pal.dim, fontSize = 12.sp, maxLines = 1)
        }
        Row(Modifier.padding(horizontal = 6.dp).clip(RoundedCornerShape(10.dp)).background(Pal.panel2).padding(3.dp)) {
            SPEEDS.forEach { sp ->
                val sel = gc.speed == sp
                Box(Modifier.clip(RoundedCornerShape(8.dp)).background(if (sel) Pal.accent else Color.Transparent)
                    .clickable { gc.speed = sp }.padding(horizontal = 8.dp, vertical = 6.dp)) {
                    if (sp == 0) Icon(Icons.Outlined.Pause, null, tint = if (sel) Pal.onAccent else Pal.text, modifier = Modifier.size(16.dp))
                    else Text("${sp}x", fontSize = 13.sp, color = if (sel) Pal.onAccent else Pal.text, fontWeight = FontWeight.Medium)
                }
            }
        }
        val profit = s.d("profit_day")
        Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.End) {
            Stat("Деньги", gc.money(s.d("cash")), if (s.d("cash") < 0) Pal.bad else Pal.good)
            Stat("За день", (if (profit >= 0) "+" else "") + gc.money(profit), if (profit >= 0) Pal.good else Pal.bad)
            Stat("Стоимость", gc.money(s.d("valuation")), Pal.violet)
        }
        Box(Modifier.padding(start = 4.dp).clip(RoundedCornerShape(10.dp)).clickable { onSettings() }.padding(8.dp)) {
            Icon(Icons.Outlined.Settings, "Настройки", tint = Pal.dim, modifier = Modifier.size(22.dp))
        }
    }
}
