package com.aisim.game

import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import org.json.JSONObject

// ================================================================ Dashboard
@Composable
fun DashboardSection(gc: GameController) {
    val st = gc.state
    val hist = st.optJSONArray("days_hist")?.let { a -> (0 until a.length()).map { a.getJSONArray(it) } } ?: emptyList()
    val sm = gc.summary
    Row(Modifier.fillMaxWidth()) {
        Kpi("Деньги", gc.money(sm.d("cash")), if (sm.d("cash") < 0) Pal.bad else Pal.good, Modifier.weight(1f))
        Kpi("Выручка в день", gc.money(sm.d("rev_day")), Pal.text, Modifier.weight(1f))
        Kpi("Прибыль в день", gc.money(sm.d("profit_day")), if (sm.d("profit_day") >= 0) Pal.good else Pal.bad, Modifier.weight(1f))
        Kpi("Стоимость компании", gc.money(sm.d("valuation")), Pal.violet, Modifier.weight(1f))
        Kpi("Репутация", "%.1f".format(sm.d("reputation")), Pal.accent, Modifier.weight(0.7f))
    }
    Row {
        Column(Modifier.weight(1.3f)) {
            Panel("Денежный поток (последние дни)") {
                LineChart(listOf(hist.map { it.getDouble(1) } to Pal.good, hist.map { it.getDouble(2) } to Pal.bad))
                Dim("Зелёный — выручка/день, красный — расходы/день")
            }
            Panel("Баланс") { LineChart(listOf(hist.map { it.getDouble(3) } to Pal.accent)) }
        }
        Column(Modifier.weight(1f)) {
            Panel("Офис") { PremiseCanvas(gc, Modifier.fillMaxWidth().height(190.dp)) }
            Panel("Сейчас") {
                val training = st.optJSONArray("models")?.objs()?.filter { it.optString("status") == "training" } ?: emptyList()
                training.forEach { m ->
                    Text("Обучение: ${m.getJSONObject("cfg").optString("name")}", fontSize = 14.sp, color = Pal.text)
                    Bar(m.d("progress"), Pal.violet)
                }
                st.optJSONArray("research_active")?.objs()?.forEach { r ->
                    Text("Исследование: ${researchName(gc, r.optString("id"))}", fontSize = 14.sp, color = Pal.text)
                    Bar(r.d("progress"), Pal.good)
                }
                KV("Репутация", "%.1f / 100".format(st.d("reputation")))
                KV("Долг", gc.money(st.optJSONArray("loans")?.objs()?.sumOf { it.d("principal") } ?: 0.0))
                st.optJSONArray("effects")?.objs()?.forEach { e -> KV("Эффект: ${effectName(e.optString("kind"))}", "×%.2f, ещё %.0f дн.".format(e.d("mult"), e.d("days_left")), Pal.warn) }
            }
            Panel("Последние события") {
                st.optJSONArray("news")?.objs()?.takeLast(6)?.reversed()?.forEach { n ->
                    Text("${GameController.dateOf(n.optLong("day"))} ${if (n.optBoolean("real")) "★" else "•"} ${n.optString("title")}", fontSize = 13.sp, color = if (n.optBoolean("real")) Pal.warn else Pal.text)
                }
            }
        }
    }
}

fun effectName(k: String) = when (k) { "market" -> "спрос"; "valuation" -> "оценки"; "hwprice" -> "цены железа"; "power" -> "электричество"; else -> k }
fun researchName(gc: GameController, id: String): String =
    gc.catalog.optJSONArray("research")?.objs()?.firstOrNull { it.getJSONObject("r").optString("id") == id }?.getJSONObject("r")?.optString("name") ?: id
fun roleName(gc: GameController, id: String): String =
    gc.catalog.optJSONArray("roles")?.objs()?.firstOrNull { it.optString("id") == id }?.optString("name") ?: id

// ================================================================ Company / staff
@Composable
fun CompanySection(gc: GameController) {
    val st = gc.state
    val staff = st.optJSONArray("staff")?.objs() ?: emptyList()
    val prem = gc.catalog.optJSONArray("premises")?.objs()?.getOrNull(st.optInt("premise"))
    Panel("Компания ${st.optJSONObject("cfg")?.optString("company")}") {
        KV("Основатель", st.optJSONObject("cfg")?.optString("founder") ?: "")
        KV("Сотрудников", "${staff.size} / ${prem?.optInt("max_staff")}")
        KV("Фонд оплаты труда", gc.money(staff.sumOf { it.d("salary") }) + " в год")
        KV("Эффективность управления", "%.0f%%".format(gc.catalog.optJSONObject("capacity")?.d("mgmt")?.times(100) ?: 100.0))
        Dim("Каждый менеджер эффективно управляет ~10 людьми. Руководитель отдела даёт +15% к производительности.")
    }
    val byRole = staff.groupBy { it.optString("role") }
    Panel("Отделы") {
        byRole.forEach { (role, list) ->
            H("${roleName(gc, role)} — ${list.size}")
            list.forEach { e ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text((if (e.optBoolean("head")) "★ " else "") + e.optString("name"), fontSize = 14.sp, color = Pal.text, modifier = Modifier.weight(1.4f))
                    Text("навык ${e.optInt("skill")}  опыт ${"%.1f".format(e.d("exp"))} г.", fontSize = 13.sp, color = Pal.dim, modifier = Modifier.weight(1.4f))
                    Text("мотив. ${e.optInt("motivation")}", fontSize = 13.sp, color = if (e.d("motivation") < 50) Pal.bad else Pal.dim, modifier = Modifier.weight(0.8f))
                    Text(gc.money(e.d("salary")) + "/год", fontSize = 13.sp, color = Pal.text, modifier = Modifier.weight(1f))
                    if (e.optInt("id") != 0) {
                        Btn("+10% ЗП", color = Pal.panel2) { gc.cmd("raise", "id" to e.optInt("id"), "pct" to 0.1) }
                        Btn("Глава", color = Pal.panel2) { gc.cmd("set_head", "id" to e.optInt("id")) }
                        Btn("Уволить", color = Pal.bad) { gc.cmd("fire", "id" to e.optInt("id")) }
                    }
                }
            }
        }
    }
    Panel("Кандидаты (обновляются ежемесячно)") {
        st.optJSONArray("candidates")?.objs()?.forEach { e ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(e.optString("name"), fontSize = 14.sp, color = Pal.text, modifier = Modifier.weight(1.2f))
                Text(roleName(gc, e.optString("role")), fontSize = 14.sp, color = Pal.accent, modifier = Modifier.weight(1.3f))
                Text("навык ${e.optInt("skill")}, опыт ${e.optInt("exp")} г.", fontSize = 13.sp, color = Pal.dim, modifier = Modifier.weight(1.2f))
                Text(gc.money(e.d("salary")) + "/год", fontSize = 14.sp, color = Pal.text, modifier = Modifier.weight(1f))
                Btn("Нанять") { gc.cmd("hire", "id" to e.optInt("id")) }
            }
        }
    }
}

// ================================================================ Premises
@Composable
fun PremiseCanvas(gc: GameController, modifier: Modifier) {
    val st = gc.state
    val level = st.optInt("premise")
    val staffN = st.optJSONArray("staff")?.length() ?: 0
    val servers = st.optJSONObject("servers")?.let { o -> o.keys().asSequence().sumOf { o.optInt(it) } } ?: 0
    val devices = st.optJSONObject("devices")?.let { o -> o.keys().asSequence().sumOf { o.optInt(it) } } ?: 0
    val training = st.optJSONArray("models")?.objs()?.any { it.optString("status") == "training" } == true
    val t = rememberInfiniteTransition(label = "leds")
    val blink by t.animateFloat(0f, 1f, infiniteRepeatable(tween(700), RepeatMode.Reverse), label = "b")
    val floorColor = listOf(Color(0xFF3A3328), Color(0xFF2B3442), Color(0xFF263238), Color(0xFF1E2A33), Color(0xFF2B3442),
        Color(0xFF22303A), Color(0xFF1B252E), Color(0xFF1B252E), Color(0xFF18212A), Color(0xFF151D25))[level.coerceIn(0, 9)]
    Canvas(modifier) {
        val w = size.width; val h = size.height
        drawRect(floorColor, Offset(0f, 0f), Size(w, h))
        // floor tiles
        val tile = (w / (8 + level * 2)).coerceAtLeast(8f)
        var x = 0f
        while (x < w) { drawLine(Color(0x22FFFFFF), Offset(x, 0f), Offset(x, h), 1f); x += tile }
        var y = 0f
        while (y < h) { drawLine(Color(0x22FFFFFF), Offset(0f, y), Offset(w, y), 1f); y += tile }
        drawRect(Color(0xFF8A94A6), Offset(2f, 2f), Size(w - 4, h - 4), style = Stroke(4f))
        if (level == 0) { // garage door
            for (i in 0..5) drawLine(Color(0xFF6B6B6B), Offset(w * 0.55f, 8f + i * 6f), Offset(w * 0.95f, 8f + i * 6f), 3f)
        }
        // desks with people
        val deskW = (w * 0.45f / 6).coerceAtMost(46f)
        val maxDesks = 30
        for (i in 0 until minOf(staffN, maxDesks)) {
            val cx = 10f + (i % 6) * (deskW + 6)
            val cy = h * 0.35f + (i / 6) * (deskW * 0.8f)
            if (cy > h - 10) break
            drawRect(Color(0xFF8D6E4F), Offset(cx, cy), Size(deskW, deskW * 0.45f))
            drawRect(Color(0xFF1E88E5), Offset(cx + deskW * 0.3f, cy + 2), Size(deskW * 0.4f, deskW * 0.25f))
            drawCircle(Color(0xFFF2C29B), deskW * 0.14f, Offset(cx + deskW / 2, cy + deskW * 0.62f))
        }
        // racks
        val rackW = (w * 0.4f / 8).coerceAtMost(26f)
        for (i in 0 until minOf(servers, 40)) {
            val rx = w * 0.55f + (i % 8) * (rackW + 4)
            val ry = h * 0.3f + (i / 8) * (rackW * 2.2f)
            if (ry > h - 10) break
            drawRect(Color(0xFF263238), Offset(rx, ry), Size(rackW, rackW * 2f))
            drawRect(Color(0xFF455A64), Offset(rx, ry), Size(rackW, rackW * 2f), style = Stroke(1.5f))
            val leds = minOf(6, (devices / maxOf(servers, 1)).coerceAtLeast(1))
            for (l in 0 until leds) {
                val on = training && ((i + l) % 2 == 0) == (blink > 0.5f)
                drawCircle(if (on) Pal.good else Color(0xFF2E7D32), 2.5f, Offset(rx + rackW * 0.25f, ry + 6 + l * (rackW * 2f - 10) / 6))
            }
        }
    }
}

@Composable
fun PremisesSection(gc: GameController) {
    val st = gc.state
    val cap = gc.catalog.optJSONObject("capacity") ?: JSONObject()
    val cur = st.optInt("premise")
    Row {
        Column(Modifier.weight(1.2f)) {
            Panel("Текущее помещение") {
                val pid = gc.catalog.optJSONArray("premises")?.objs()?.getOrNull(cur)?.optString("id") ?: "garage"
                Row {
                    PremiseCanvas(gc, Modifier.weight(1f).height(230.dp))
                    if (hasImage(LocalContext.current, "pr_$pid")) { Spacer(Modifier.width(8.dp)); Picture("pr_$pid", Modifier.weight(1f).height(230.dp)) }
                }
                KV("Электрическая мощность", "${power(cap.d("it_kw") * cap.d("pue"))} из ${power(cap.d("power_kw"))}")
                KV("Серверы", "${cap.optInt("servers")} / ${cap.optInt("server_cap")}")
                KV("Слоты для GPU/CPU", "${cap.optInt("device_count")} / ${cap.optInt("slots")}")
                KV("PUE", "%.2f".format(cap.d("pue")))
                KV("Цена электроэнергии", "$%.3f / kWh".format(cap.d("power_price")))
                KV("Владение", if (st.optBoolean("premise_owned")) "Собственность" else "Аренда")
            }
        }
        Column(Modifier.weight(1f)) {
            Panel("Путь развития") {
                gc.catalog.optJSONArray("premises")?.objs()?.forEachIndexed { i, p ->
                    Row(Modifier.padding(vertical = 5.dp), verticalAlignment = Alignment.CenterVertically) {
                    Picture("pr_${p.optString("id")}", Modifier.size(width = 96.dp, height = 72.dp), credit = false)
                    Spacer(Modifier.width(10.dp))
                    Column(Modifier.weight(1f)) {
                        Text("${i + 1}. ${p.optString("name")}" + if (i == cur) "  ← вы здесь" else "", color = if (i == cur) Pal.accent else Pal.text, fontSize = 15.sp)
                        Dim("${"%.0f".format(p.d("area_m2"))} м² · до ${p.optInt("max_staff")} сотр. · ${p.optInt("max_servers")} серверов · ${power(p.d("power_kw"))} · PUE ${p.d("pue")}")
                        Dim("Аренда ${gc.money(p.d("rent_month"))}/мес · покупка ${gc.money(p.d("buy"))}")
                        if (i == cur + 1 || (i < cur && i > 0)) Row {
                            Btn("Арендовать") { gc.cmd("move_premise", "id" to p.optString("id"), "buy" to false) }
                            Btn("Купить", color = Pal.good) { gc.cmd("move_premise", "id" to p.optString("id"), "buy" to true) }
                        }
                    }
                    }
                }
            }
        }
    }
}

// ================================================================ Hardware
@Composable
fun HardwareSection(gc: GameController) {
    var tab by remember { mutableIntStateOf(0) }
    var qty by remember { mutableDoubleStateOf(1.0) }
    val cap = gc.catalog.optJSONObject("capacity") ?: JSONObject()
    Panel {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Chip("Ускорители и CPU", tab == 0) { tab = 0 }
            Chip("Серверы", tab == 1) { tab = 1 }
            Chip("Мои устройства", tab == 2) { tab = 2 }
            Spacer(Modifier.width(12.dp))
            NumField("Количество", qty, Modifier.width(130.dp)) { qty = it.coerceIn(1.0, 100000.0) }
        }
        Dim("Слоты ${cap.optInt("device_count")}/${cap.optInt("slots")} · серверы ${cap.optInt("servers")}/${cap.optInt("server_cap")} · мощность ${power(cap.d("it_kw") * cap.d("pue"))}/${power(cap.d("power_kw"))}. Значения — теоретический пик, dense, без sparsity. Реальная утилизация (MFU) обычно 30–50%.")
    }
    val q = qty.toInt()
    when (tab) {
        0, 2 -> gc.catalog.optJSONArray("devices")?.objs()?.filter { if (tab == 2) it.optInt("owned") + it.optInt("rented") > 0 else true }?.forEach { e ->
            val d = e.getJSONObject("d")
            val avail = e.optBoolean("available")
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Picture(deviceImage(d.optString("id")), Modifier.size(width = 120.dp, height = 84.dp), fit = ContentScale.Fit, credit = false)
                    Spacer(Modifier.width(12.dp))
                    Column(Modifier.weight(1f)) {
                        Text(d.optString("name") + if (!avail) "  (выйдет в ${d.optInt("year")})" else "", color = if (avail) Pal.text else Pal.dim, fontSize = 16.sp)
                        Dim("${d.optString("vendor")} · ${d.optString("arch")} · ${d.optInt("year")} · ${d.optString("kind").uppercase()}")
                    }
                    Text("Есть: ${e.optInt("owned")} · аренда: ${e.optInt("rented")} · свободно: ${e.optInt("free")}", fontSize = 13.sp, color = Pal.dim)
                }
                Row {
                    Column(Modifier.weight(1f)) {
                        KV("Память", bytesGB(d.d("mem_gb")))
                        KV("Пропускная способность", if (d.d("bw_gbs") >= 1000) "%.2f TB/s".format(d.d("bw_gbs") / 1000) else "%.1f GB/s".format(d.d("bw_gbs")))
                        KV("Энергопотребление", d.dn("watts")?.let { "%.0f W".format(it) } ?: "Нет публичных данных")
                        KV("Цена запуска (MSRP)", d.dn("msrp")?.let { gc.money(it) } ?: "Нет офиц. цены")
                        KV("Цена в игре сейчас", if (d.optBoolean("rent_only")) "только облако" else gc.money(e.d("street_price")) + if (d.dn("msrp") == null) " (игровая оценка)" else "")
                    }
                    Column(Modifier.weight(1f)) {
                        val est = if (d.optBoolean("estimate")) " ≈" else ""
                        KV("FP32", tflopsStr(d.dn("fp32")) + est)
                        KV("FP16", tflopsStr(d.dn("fp16")))
                        KV("BF16", tflopsStr(d.dn("bf16")))
                        KV("FP8", tflopsStr(d.dn("fp8")))
                        KV("INT8", d.dn("int8")?.let { "%.1f TOPS".format(it) } ?: "Нет публичных данных")
                    }
                }
                Dim("Технологии: ${d.optJSONArray("tech")?.strs()?.joinToString()}  ·  Источник: ${d.optString("src")}")
                if (!d.optBoolean("ml_capable")) Text("Не пригоден для обучения нейросетей (нет программируемых вычислений)", color = Pal.warn, fontSize = 13.sp)
                if (avail) Row {
                    if (!d.optBoolean("rent_only")) Btn("Купить ×$q") { gc.cmd("buy_device", "id" to d.optString("id"), "qty" to q) }
                    if (d.optString("kind") != "cpu" && d.d("rent_hour") > 0) Btn("Арендовать ×$q ($%.2f/ч)".format(d.d("rent_hour")), color = Pal.violet) { gc.cmd("rent_device", "id" to d.optString("id"), "qty" to q) }
                    if (e.optInt("owned") > 0) Btn("Продать ×$q", color = Pal.bad) { gc.cmd("sell_device", "id" to d.optString("id"), "qty" to q) }
                    if (e.optInt("rented") > 0) Btn("Снять аренду ×$q", color = Pal.panel2) { gc.cmd("stop_rent", "id" to d.optString("id"), "qty" to q) }
                }
            }
        }
        1 -> gc.catalog.optJSONArray("servers")?.objs()?.forEach { s ->
            val owned = gc.state.optJSONObject("servers")?.optInt(s.optString("id")) ?: 0
            Panel {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Picture(serverImage(s.optString("id")), Modifier.size(width = 120.dp, height = 84.dp), fit = ContentScale.Fit, credit = false)
                    Spacer(Modifier.width(12.dp))
                    Text(s.optString("name"), color = Pal.text, fontSize = 16.sp)
                }
                Dim("С ${s.optInt("year")} · слотов для ускорителей: ${s.optInt("slots")} · ${"%.0f".format(s.d("watts"))} W · ${if (s.optBoolean("liquid")) "жидкостное" else "воздушное"} охлаждение · ${gc.money(s.d("cost"))} · в наличии: $owned")
                Dim("Включает CPU, ОЗУ, NVMe SSD, сеть и резервированные блоки питания. Источник: ${s.optString("src")}")
                Btn("Купить ×$q") { gc.cmd("buy_server", "id" to s.optString("id"), "qty" to q) }
            }
        }
    }
}

// ================================================================ Data centers
@Composable
fun DataCentersSection(gc: GameController) {
    var mw by remember { mutableDoubleStateOf(10.0) }
    var liquid by remember { mutableStateOf(true) }
    var name by remember { mutableStateOf("") }
    Panel("Построить дата-центр") {
        Dim("Доступно после открытия «Исследовательского центра». Стоимость ≈ \$8–11 млн за MW IT-мощности (воздух/жидкость), срок строительства зависит от мощности.")
        Row(verticalAlignment = Alignment.CenterVertically) {
            TextIn("Название", name, Modifier.width(180.dp)) { name = it }
            NumField("Мощность, MW", mw, Modifier.width(140.dp)) { mw = it }
            Toggle("Жидкостное охлаждение", liquid) { liquid = it }
            Btn("Строить") { gc.cmd("build_dc", "name" to name, "mw" to mw, "liquid" to liquid) }
        }
    }
    gc.state.optJSONArray("datacenters")?.objs()?.forEach { d ->
        Panel(d.optString("name")) {
            if (d.d("days_left") > 0) Text("Строится: осталось %.0f дней".format(d.d("days_left")), color = Pal.warn, fontSize = 14.sp)
            Row {
                Column(Modifier.weight(1f)) {
                    KV("Мощность", power(d.d("mw") * 1000))
                    KV("Площадь", "%.0f м²".format(d.d("area_m2")))
                    KV("Стоек", d.optInt("racks").toString())
                    KV("Мест для серверов", d.optInt("server_slots").toString())
                    KV("Охлаждение", if (d.optBoolean("liquid")) "Жидкостное" else "Воздушное")
                }
                Column(Modifier.weight(1f)) {
                    KV("PUE", "%.2f".format(d.d("pue")))
                    KV("Надёжность", "%.3f%%".format(d.d("reliability")))
                    KV("Задержка", "%.1f ms".format(d.d("latency_ms")))
                    KV("Сеть", "%.1f Tbit/s".format(d.d("network_tbps")))
                    KV("Стоимость строительства", gc.money(d.d("build_cost")))
                    KV("Обслуживание", gc.money(d.d("build_cost") * 0.02) + "/год")
                }
            }
        }
    }
    Panel("Облачная аренда") {
        Dim("Аренда ускорителей доступна в разделе «Оборудование» с августа 2006 (Amazon EC2). Провайдеры сейчас: ${gc.catalog.optJSONArray("clouds")?.strs()?.joinToString() ?: "—"}")
    }
}

// ================================================================ Research
@Composable
fun ResearchSection(gc: GameController) {
    val list = gc.catalog.optJSONArray("research")?.objs() ?: emptyList()
    Panel("Дерево исследований") {
        Dim("Исследования из будущего доступны, но стоят дороже и идут дольше. Скорость зависит от исследователей и ML-инженеров. Технологии старше 5 лет на момент старта считаются общедоступными.")
    }
    list.groupBy { it.getJSONObject("r").optString("cat") }.forEach { (cat, items) ->
        Panel(cat) {
            items.forEach { e ->
                val r = e.getJSONObject("r")
                val done = e.optBoolean("done")
                val active = if (e.isNull("active")) null else e.optDouble("active")
                Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.padding(vertical = 2.dp)) {
                    Column(Modifier.weight(1f)) {
                        Text((if (done) "✓ " else "") + r.optString("name") + " (${r.optInt("year")})", fontSize = 15.sp,
                            color = if (done) Pal.good else if (e.optBoolean("reqs_met")) Pal.text else Pal.dim)
                        val req = r.optJSONArray("req")?.strs()?.joinToString { researchName(gc, it) }
                        Dim("${r.optString("effect")} · ${gc.money(r.d("cost"))} (базово) · ${r.optInt("days")} дн. · сотрудников ${r.optInt("staff")}" + if (!req.isNullOrEmpty()) " · требует: $req" else "")
                        if (e.optInt("ahead_years") > 0) Text("Опережает историю на ${e.optInt("ahead_years")} г.", color = Pal.warn, fontSize = 13.sp)
                        if (active != null) Bar(active, Pal.good)
                    }
                    if (!done && active == null && e.optBoolean("reqs_met")) Btn("Начать") { gc.cmd("research", "id" to r.optString("id")) }
                }
            }
        }
    }
}

fun deviceImage(id: String) = "hw_" + when (id) {
    "mi300x", "mi325x" -> "mi250x"; "h200" -> "h100"; "gb200" -> "b200"; "tpuv5p" -> "tpuv4"; "trn2" -> "trn1"; else -> id
}
fun serverImage(id: String) = "srv_" + when (id) { "ws" -> "ws"; "srv2" -> "srv2"; else -> "dgx1" }
