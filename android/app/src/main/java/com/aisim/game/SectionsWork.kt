@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package com.aisim.game

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject

/** Small rounded card used in grids. */
@Composable
fun TileCard(modifier: Modifier = Modifier, highlight: Color? = null, content: @Composable ColumnScope.() -> Unit) {
    Column(
        modifier.padding(4.dp).clip(RoundedCornerShape(12.dp)).background(Pal.panel)
            .border(1.dp, highlight ?: Pal.line, RoundedCornerShape(12.dp)).padding(12.dp),
        content = content
    )
}

// ================================================================ Работа: обычная работа + контракты
@Composable
fun JobSection(gc: GameController) {
    val st = gc.state
    val jobs = gc.catalog.optJSONArray("jobs")?.objs() ?: emptyList()
    val cur = st.optString("job")
    val mode = st.optString("job_mode", "full")
    Panel("Обычная работа") {
        Dim("Пока компания не приносит денег, основатель может работать по найму. Полный день даёт всю зарплату, но на компанию остаётся ~25% вашего времени; полставки — 50% зарплаты и ~60% времени.")
        if (cur.isNotEmpty()) {
            val j = jobs.firstOrNull { it.optString("id") == cur }
            Row(verticalAlignment = Alignment.CenterVertically) {
                Column(Modifier.weight(1f)) {
                    Text("Вы работаете: ${j?.optString("title") ?: cur}", fontSize = 16.sp, color = Pal.good, fontWeight = FontWeight.SemiBold)
                    Dim((if (mode == "part") "Полставки" else "Полный день") + " · " + gc.money(j?.d(if (mode == "part") "part" else "full") ?: 0.0) + " в год")
                }
                Btn("Уволиться", color = Pal.bad) { gc.cmd("quit_job") }
            }
        }
    }
    FlowRow {
        jobs.forEach { j ->
            val ok = j.optBoolean("ok")
            TileCard(Modifier.width(300.dp), if (j.optString("id") == cur) Pal.good else null) {
                Text(j.optString("title"), fontSize = 15.sp, color = if (ok) Pal.text else Pal.dim, fontWeight = FontWeight.SemiBold)
                Dim("${gc.money(j.d("full"))} / год · полставки ${gc.money(j.d("part"))}")
                if (!ok) Text("Нужно исследовать: ${j.optString("req")}", fontSize = 13.sp, color = Pal.warn)
                else Row {
                    Btn("Полный день", color = Pal.panel2) { gc.cmd("take_job", "id" to j.optString("id"), "mode" to "full") }
                    Btn("Полставки", color = Pal.panel2) { gc.cmd("take_job", "id" to j.optString("id"), "mode" to "part") }
                }
            }
        }
    }
    val active = st.optJSONArray("contracts")?.objs() ?: emptyList()
    val offers = st.optJSONArray("contract_offers")?.objs() ?: emptyList()
    Panel("Контракты (${active.size}/3)") {
        Dim("Заказы от компаний. Выполняются вами и сотрудниками (ML, исследователи, данные, продукт). Новые предложения — каждый месяц, новые виды заказов открываются исследованиями. Срыв срока — неустойка 10% и −1 репутации.")
        if (active.isEmpty()) Dim("Активных контрактов нет.")
        active.forEach { c ->
            Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 4.dp)) {
                Column(Modifier.weight(1f)) {
                    Text("${c.optString("title")} — ${gc.money(c.d("reward"))}", fontSize = 15.sp, color = Pal.text)
                    Dim("Клиент: ${c.optString("client")} · срок до ${GameController.dateOf(c.optLong("deadline"))}")
                    Bar(c.d("progress"), Pal.good)
                }
                Btn("Отказаться", color = Pal.panel2) { gc.cmd("drop_contract", "id" to c.optInt("id")) }
            }
        }
    }
    if (offers.isNotEmpty()) {
        H("Предложения этого месяца")
        FlowRow {
            offers.forEach { c ->
                TileCard(Modifier.width(300.dp)) {
                    Text(c.optString("title"), fontSize = 15.sp, color = Pal.text, fontWeight = FontWeight.SemiBold)
                    Dim("Клиент: ${c.optString("client")}")
                    Text(gc.money(c.d("reward")), color = Pal.good, fontSize = 16.sp)
                    Dim("Объём: ~${"%.0f".format(c.d("work"))} чел.-дней · срок ${c.optLong("deadline")} дн.")
                    Btn("Взять", enabled = active.size < 3) { gc.cmd("take_contract", "id" to c.optInt("id")) }
                }
            }
        }
    }
}

// ================================================================ Исследования по вкладкам
@Composable
fun ResearchSection(gc: GameController) {
    val list = gc.catalog.optJSONArray("research")?.objs() ?: emptyList()
    val tabs = gc.catalog.optJSONArray("tabs")?.strs() ?: emptyList()
    var tab by remember { mutableStateOf("Бизнес") }
    var showDone by remember { mutableStateOf(false) }
    val active = gc.state.optJSONArray("research_active")?.objs() ?: emptyList()
    if (active.isNotEmpty()) Panel("Идут сейчас") {
        active.forEach { a ->
            Text(researchName(gc, a.optString("id")), fontSize = 14.sp, color = Pal.text)
            Bar(a.d("progress"), Pal.good)
        }
    }
    FlowRow(Modifier.padding(vertical = 4.dp)) {
        tabs.forEach { t ->
            val items = list.filter { it.getJSONObject("r").optString("cat") == t }
            val done = items.count { it.optBoolean("done") }
            val avail = items.count { !it.optBoolean("done") && it.optBoolean("reqs_met") && it.isNull("active") }
            val sel = t == tab
            Row(
                Modifier.padding(3.dp).clip(RoundedCornerShape(18.dp)).background(if (sel) Pal.accent else Pal.panel2)
                    .clickable { tab = t }.padding(horizontal = 12.dp, vertical = 7.dp), verticalAlignment = Alignment.CenterVertically
            ) {
                Text("$t  $done/${items.size}", fontSize = 13.sp, color = if (sel) Pal.onAccent else Pal.text)
                if (avail > 0 && !sel) Box(Modifier.padding(start = 5.dp).size(7.dp).clip(RoundedCornerShape(4.dp)).background(Pal.good))
            }
        }
    }
    val items = list.filter { it.getJSONObject("r").optString("cat") == tab }
    val (doneItems, rest) = items.partition { it.optBoolean("done") }
    val sorted = rest.sortedWith(compareBy({ if (!it.isNull("active")) 0 else if (it.optBoolean("reqs_met")) 1 else 2 }, { it.getJSONObject("r").optInt("year") }))
    if (tab == "Бизнес") Dim("Бизнес-исследования открывают новые вкладки игры и возможности компании.")
    FlowRow {
        sorted.forEach { e -> ResearchCard(gc, e) }
    }
    if (doneItems.isNotEmpty()) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            H("Изучено: ${doneItems.size}")
            Btn(if (showDone) "Скрыть" else "Показать", color = Pal.panel2) { showDone = !showDone }
        }
        if (showDone) FlowRow { doneItems.forEach { e -> ResearchCard(gc, e) } }
    }
}

@Composable
fun ResearchCard(gc: GameController, e: JSONObject) {
    val r = e.getJSONObject("r")
    val done = e.optBoolean("done")
    val reqs = e.optBoolean("reqs_met")
    val active = if (e.isNull("active")) null else e.optDouble("active")
    TileCard(Modifier.width(330.dp), when { done -> Pal.good.copy(alpha = 0.5f); active != null -> Pal.accent; else -> null }) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Text((if (done) "✓ " else if (!reqs) "🔒 " else "") + r.optString("name"), fontSize = 15.sp, fontWeight = FontWeight.SemiBold,
                color = if (done) Pal.good else if (reqs) Pal.text else Pal.dim, modifier = Modifier.weight(1f))
            Text(r.optInt("year").toString(), fontSize = 13.sp, color = Pal.dim)
        }
        val unlocks = e.optJSONArray("unlocks")?.strs() ?: emptyList()
        if (unlocks.isNotEmpty()) Text("Открывает: " + unlocks.joinToString(), fontSize = 13.sp, color = Pal.accent, lineHeight = 17.sp)
        if (r.optString("effect").isNotEmpty()) Dim(r.optString("effect"))
        if (!done) {
            if (!reqs) Text("Требует: " + (e.optJSONArray("req_names")?.strs()?.joinToString() ?: ""), fontSize = 13.sp, color = Pal.warn, lineHeight = 17.sp)
            Dim("${gc.money(e.d("price"))} · ~${r.optInt("days")} дн. · команда ${r.optInt("staff")}")
            if (e.optInt("ahead_years") > 0) Text("Раньше истории на ${e.optInt("ahead_years")} г. — дороже и дольше", color = Pal.warn, fontSize = 13.sp)
            if (active != null) Bar(active, Pal.good)
            else if (reqs) Btn("Исследовать") { gc.cmd("research", "id" to r.optString("id")) }
        }
    }
}
