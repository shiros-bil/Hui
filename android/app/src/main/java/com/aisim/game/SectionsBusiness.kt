package com.aisim.game

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Slider
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import org.json.JSONArray
import org.json.JSONObject

fun doneModels(gc: GameController) = gc.state.optJSONArray("models")?.objs()?.filter { it.optString("status") == "done" } ?: emptyList()
fun benchName(gc: GameController, id: String) = gc.catalog.optJSONArray("benchmarks")?.objs()?.firstOrNull { it.optString("id") == id }?.optString("name") ?: id

// ================================================================ Benchmarks
@Composable
fun BenchmarksSection(gc: GameController) {
    val models = doneModels(gc)
    var sel by remember { mutableIntStateOf(-1) }
    Panel("Бенчмарки") {
        Dim("Результаты ваших моделей и конкурентов — СИМУЛЯЦИЯ игры (scaling law Chinchilla + модификаторы). Это не реальные опубликованные результаты. Бенчмарк появляется в рейтинге с года своего создания.")
        Choice("Страница модели", models.map { it.optInt("id") to it.getJSONObject("cfg").optString("name") }, sel) { sel = it }
    }
    models.firstOrNull { it.optInt("id") == sel }?.let { m ->
        val ev = m.optJSONObject("eval")
        Panel("Модель ${m.getJSONObject("cfg").optString("name")}") {
            KV("Loss", "%.3f".format(ev?.d("loss") ?: 0.0))
            KV("Качество (норм.)", "%.1f%%".format((ev?.d("quality") ?: 0.0) * 100))
            ev?.optJSONArray("benches")?.let { a ->
                (0 until a.length()).map { a.getJSONArray(it) }.forEach { b ->
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Text(benchName(gc, b.getString(0)), fontSize = 14.sp, color = Pal.text, modifier = Modifier.width(200.dp))
                        Text("%.1f".format(b.getDouble(1)), fontSize = 14.sp, color = Pal.accent, modifier = Modifier.width(60.dp))
                        Bar(b.getDouble(2), Pal.accent, Modifier.weight(1f).height(8.dp))
                    }
                }
            }
            if (!m.optBoolean("bench_published")) Btn("Опубликовать результаты") { gc.cmd("publish_bench", "id" to m.optInt("id")) } else Dim("Результаты опубликованы")
        }
    }
    Panel("Мировой рейтинг по категориям") {
        gc.ranking.objs().forEach { b ->
            H(b.optString("name") + if (b.optBoolean("lower_better")) " (меньше — лучше)" else "")
            val rows = b.optJSONArray("rows") ?: JSONArray()
            (0 until minOf(rows.length(), 8)).map { rows.getJSONArray(it) }.forEachIndexed { i, r ->
                Row {
                    Text("${i + 1}.", fontSize = 14.sp, color = Pal.dim, modifier = Modifier.width(28.dp))
                    Text(r.getString(0), fontSize = 14.sp, color = if (r.getBoolean(2)) Pal.good else Pal.text, modifier = Modifier.weight(1f))
                    Text("%.1f".format(r.getDouble(1)), fontSize = 14.sp, color = Pal.text)
                }
            }
        }
    }
    Panel("График прогресса (лучшее качество ваших моделей по дате выпуска)") {
        LineChart(listOf(models.sortedBy { it.optLong("finished") }.runningFold(0.0) { acc, m -> maxOf(acc, m.optJSONObject("eval")?.d("quality") ?: 0.0) }.drop(1) to Pal.good), zeroLine = true)
    }
}

// ================================================================ API & open weights
@Composable
fun ApiSection(gc: GameController) {
    val models = doneModels(gc)
    if (models.isEmpty()) { Panel("API") { Dim("Сначала обучите модель.") }; return }
    models.forEach { m ->
        val api = m.getJSONObject("api")
        val c = m.getJSONObject("cfg")
        val id = m.optInt("id")
        val text = c.optString("mtype") in listOf("llm", "code", "multimodal", "science")
        val ref = gc.catalog.optJSONObject("ref_prices")?.d(c.optString("mtype")) ?: 0.0
        Panel("${c.optString("name")} (${c.optString("mtype")})") {
            Row {
                Column(Modifier.weight(1f)) {
                    Toggle("Публичный API", api.optBoolean("enabled")) { gc.cmd("set_api", "id" to id, "enabled" to it) }
                    if (text) {
                        NumField("Цена за 1M входных токенов, $", api.d("price_in"), Modifier.width(240.dp)) { gc.cmd(JSONObject().put("cmd", "set_api").put("id", id).put("price_in", it), quiet = true) }
                        NumField("Цена за 1M выходных токенов, $", api.d("price_out"), Modifier.width(240.dp)) { gc.cmd(JSONObject().put("cmd", "set_api").put("id", id).put("price_out", it), quiet = true) }
                    } else {
                        val unit = when (c.optString("mtype")) { "image" -> "изображение"; "video" -> "секунду видео"; "audio", "speech" -> "аудиоминуту"; "embed" -> "1M токенов"; else -> "1000 запросов" }
                        NumField("Цена за $unit, $", api.d("price_unit"), Modifier.width(240.dp)) { gc.cmd(JSONObject().put("cmd", "set_api").put("id", id).put("price_unit", it), quiet = true) }
                    }
                    Dim("Рыночная референсная цена: $%.4f".format(ref))
                    Toggle("Подписка", api.optBoolean("sub_enabled")) { gc.cmd("set_api", "id" to id, "sub_enabled" to it) }
                    NumField("Цена подписки, $/мес", api.d("sub_price"), Modifier.width(200.dp)) { gc.cmd(JSONObject().put("cmd", "set_api").put("id", id).put("sub_price", it), quiet = true) }
                    Toggle("Корпоративные тарифы (нужны продажи/юристы)", api.optBoolean("enterprise")) { gc.cmd("set_api", "id" to id, "enterprise" to it) }
                    Toggle("Бесплатный тариф", api.optBoolean("free_tier")) { gc.cmd("set_api", "id" to id, "free_tier" to it) }
                    Row {
                        NumField("RPM", api.d("rpm"), Modifier.width(120.dp)) { gc.cmd(JSONObject().put("cmd", "set_api").put("id", id).put("rpm", it), quiet = true) }
                        NumField("TPM", api.d("tpm"), Modifier.width(140.dp)) { gc.cmd(JSONObject().put("cmd", "set_api").put("id", id).put("tpm", it), quiet = true) }
                    }
                    Choice("Модерация", listOf("strict" to "Строгая", "moderate" to "Умеренная", "minimal" to "Минимальная", "custom" to "Своя"), c.optString("moderation")) { gc.cmd("set_api", "id" to id, "moderation" to it) }
                    Toggle("Контент 18+", c.optBoolean("adult")) { gc.cmd("set_api", "id" to id, "adult" to it) }
                }
                Column(Modifier.weight(1f)) {
                    H("Статистика")
                    KV("Доля рынка сегмента", "%.3f%%".format(api.d("share") * 100))
                    KV("Клиентов", num(api.d("customers"), 0))
                    KV("Подписчиков", num(api.d("subscribers"), 0))
                    KV(if (text) "Токенов в день" else "Единиц в день", num(api.d("units_day") * if (text) 1e6 else 1.0))
                    KV("Доход в день", gc.money(api.d("revenue_day")), Pal.good)
                    KV("Расходы на инференс в день", gc.money(api.d("inference_cost_day")), Pal.bad)
                    KV("Прибыль в день", gc.money(api.d("revenue_day") - api.d("inference_cost_day")))
                    KV("Выручка всего", gc.money(api.d("revenue_total")))
                    H("API-ключи")
                    api.optJSONArray("keys")?.strs()?.forEach { Dim(it) }
                    Btn("Создать ключ", color = Pal.panel2) { gc.cmd("set_api", "id" to id, "new_key" to true) }
                }
                Column(Modifier.weight(1f)) {
                    val open = m.getJSONObject("open")
                    H("Открытые веса")
                    if (open.optBoolean("published")) {
                        KV("Лицензия", open.optString("license"))
                        KV("Площадка", if (open.optBoolean("hf")) "Hugging Face" else "Собственный сайт")
                        KV("Версия", open.optInt("version").toString())
                        KV("Скачивания", num(open.d("downloads"), 0))
                        KV("Лайки", num(open.d("likes"), 0))
                        KV("Обсуждения", num(open.d("discussions"), 0))
                    } else Dim("Веса закрыты")
                    var lic by remember(id) { mutableStateOf("apache-2.0") }
                    var card by remember(id) { mutableStateOf("") }
                    var withData by remember(id) { mutableStateOf(false) }
                    Choice("Лицензия", listOf("apache-2.0" to "Apache 2.0", "mit" to "MIT", "llama-like" to "Community", "cc-by-nc" to "CC BY-NC"), lic) { lic = it }
                    TextIn("Карточка модели / описание", card) { card = it }
                    Toggle("Опубликовать и датасет", withData) { withData = it }
                    Row {
                        Btn("На Hugging Face") { gc.cmd("publish_weights", "id" to id, "license" to lic, "hf" to true, "card" to card, "dataset" to withData) }
                        Btn("На свой сайт", color = Pal.panel2) { gc.cmd("publish_weights", "id" to id, "license" to lic, "hf" to false, "card" to card, "dataset" to withData) }
                    }
                    Dim("Открытые веса повышают популярность и репутацию, но снижают эксклюзивность API (−20% спроса при пермиссивной лицензии).")
                }
            }
        }
    }
}

// ================================================================ Finance
@Composable
fun FinanceSection(gc: GameController) {
    val st = gc.state
    var period by remember { mutableIntStateOf(1) }
    var loanAmt by remember { mutableDoubleStateOf(10000.0) }
    val months = st.optJSONArray("months")?.objs() ?: emptyList()
    val cur = st.optJSONObject("month")
    val allM = months + listOfNotNull(cur)
    fun revOf(p: JSONObject) = p.getJSONObject("rev").let { r -> listOf("api", "subs", "enterprise", "licensing", "contracts", "other", "job").sumOf { r.d(it) } }
    fun costOf(p: JSONObject) = p.getJSONObject("cost").let { c -> c.keys().asSequence().sumOf { c.d(it) } }
    data class Row4(val label: String, val rev: JSONObject, val cost: JSONObject)
    fun merge(list: List<JSONObject>, label: String): Row4 {
        val r = JSONObject(); val c = JSONObject()
        list.forEach { p ->
            p.getJSONObject("rev").let { x -> x.keys().forEach { k -> r.put(k, r.d(k) + x.d(k)) } }
            p.getJSONObject("cost").let { x -> x.keys().forEach { k -> c.put(k, c.d(k) + x.d(k)) } }
        }
        return Row4(label, r, c)
    }
    val rows: List<Row4> = when (period) {
        0 -> st.optJSONArray("days_hist")?.let { a -> (0 until a.length()).map { a.getJSONArray(it) } }?.takeLast(14)?.map {
            Row4(GameController.dateOf(it.getLong(0)), JSONObject().put("total", it.getDouble(1)), JSONObject().put("total", it.getDouble(2)))
        } ?: emptyList()
        1 -> allM.takeLast(12).map { merge(listOf(it), it.optString("label")) }
        2 -> allM.groupBy { val p = it.optString("label").split("."); "Q${(p[0].toInt() - 1) / 3 + 1} ${p.getOrElse(1) { "" }}" }.entries.toList().takeLast(8).map { merge(it.value, it.key) }
        else -> allM.groupBy { it.optString("label").substringAfter(".") }.entries.toList().takeLast(10).map { merge(it.value, it.key) }
    }
    Panel("Финансовые отчёты") {
        Choice("Период", listOf(0 to "День", 1 to "Месяц", 2 to "Квартал", 3 to "Год"), period) { period = it }
        LineChart(listOf(rows.map { r -> r.rev.keys().asSequence().filter { it != "investment" }.sumOf { r.rev.d(it) } } to Pal.good, rows.map { r -> r.cost.keys().asSequence().sumOf { r.cost.d(it) } } to Pal.bad))
        Row(Modifier.padding(top = 6.dp)) {
            listOf("Период", "Выручка", "Расходы", "Чистая прибыль", "Инвестиции").forEach { Text(it, color = Pal.dim, fontSize = 13.sp, modifier = Modifier.weight(1f)) }
        }
        rows.reversed().forEach { r ->
            val rev = r.rev.keys().asSequence().filter { it != "investment" }.sumOf { r.rev.d(it) }
            val cost = r.cost.keys().asSequence().sumOf { r.cost.d(it) }
            Row {
                Text(r.label, fontSize = 14.sp, color = Pal.text, modifier = Modifier.weight(1f))
                Text(gc.money(rev), fontSize = 14.sp, color = Pal.good, modifier = Modifier.weight(1f))
                Text(gc.money(cost), fontSize = 14.sp, color = Pal.bad, modifier = Modifier.weight(1f))
                Text(gc.money(rev - cost), fontSize = 14.sp, color = if (rev >= cost) Pal.good else Pal.bad, modifier = Modifier.weight(1f))
                Text(gc.money(r.rev.d("investment")), fontSize = 14.sp, color = Pal.violet, modifier = Modifier.weight(1f))
            }
        }
    }
    if (period != 0) rows.lastOrNull()?.let { r ->
        Row {
            Panel("Структура выручки: ${r.label}", Modifier.weight(1f)) {
                listOf("api" to "API", "subs" to "Подписки", "enterprise" to "Корпоративные", "licensing" to "Лицензирование", "contracts" to "Контракты", "job" to "Зарплата основателя", "other" to "Прочее", "investment" to "Инвестиции").forEach { (k, n) -> KV(n, gc.money(r.rev.d(k))) }
            }
            Panel("Структура расходов: ${r.label}", Modifier.weight(1f)) {
                listOf("salaries" to "Зарплаты", "rent" to "Аренда", "power" to "Электричество", "cloud" to "Облако", "inference" to "Инференс", "research" to "Исследования",
                    "data" to "Данные", "interest" to "Проценты", "tax" to "Налоги", "capex" to "Закупки оборудования", "maintenance" to "Обслуживание", "other" to "Прочее").forEach { (k, n) -> KV(n, gc.money(r.cost.d(k))) }
            }
        }
    }
    gc.catalog.optJSONObject("valuation_parts")?.let { v ->
        Panel("Стоимость компании: ${gc.money(gc.summary.d("valuation"))}") {
            Dim("Считается как у реальных инвесторов: максимум из чистых активов, мультипликатора к выручке и оценки последнего раунда (без раунда она снижается со временем). Для публичной компании — капитализация.")
            KV("Чистые активы (деньги + оборудование + недвижимость − долг)", gc.money(v.d("book")))
            KV("Годовая выручка бизнеса (без вашей зарплаты)", gc.money(v.d("revenue")))
            KV("Мультипликатор выручки для ИИ-компаний в этом году", "×%.1f".format(v.d("multiple")))
            KV("Годовая прибыль", gc.money(v.d("profit")))
            KV("Оценка последнего раунда", if (v.d("last_round") > 0) gc.money(v.d("last_round")) else "—")
            KV("Потрачено на исследования", gc.money(v.d("rnd")))
        }
    }
    Panel("Кредиты") {
        Dim("Базовая ставка + спред: %.2f%% годовых (зависит от исторического года и сложности)".format(gc.catalog.d("loan_rate") * 100))
        Row(verticalAlignment = Alignment.CenterVertically) {
            NumField("Сумма, $", loanAmt, Modifier.width(180.dp)) { loanAmt = it }
            Btn("Взять кредит") { gc.cmd("take_loan", "amount" to loanAmt) }
        }
        st.optJSONArray("loans")?.objs()?.forEachIndexed { i, l ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("${gc.money(l.d("principal"))} под %.2f%% · с ${GameController.dateOf(l.optLong("taken"))} на %.0f лет".format(l.d("rate") * 100, l.d("term_days") / 365), fontSize = 14.sp, color = Pal.text, modifier = Modifier.weight(1f))
                Btn("Погасить ${gc.money(loanAmt)}", color = Pal.panel2) { gc.cmd("repay_loan", "idx" to i, "amount" to loanAmt) }
            }
        }
    }
}

// ================================================================ Exchange
@Composable
fun ExchangeSection(gc: GameController) {
    val stock = gc.state.optJSONObject("stock") ?: JSONObject()
    val shares = stock.d("shares")
    val founderPct = stock.d("founder_shares") / shares.coerceAtLeast(1.0) * 100
    Panel("Акционерный капитал") {
        KV("Оценка компании", gc.money(gc.state.d("valuation")), Pal.violet)
        KV("Акций выпущено", num(shares, 0))
        KV("Доля основателя", "%.2f%%".format(founderPct), if (founderPct > 50) Pal.good else Pal.warn)
        stock.optJSONArray("investors")?.objs()?.forEach { KV(it.optString("name"), "%.2f%%".format(it.d("shares") / shares * 100)) }
    }
    if (stock.optBoolean("public")) {
        val hist = stock.optJSONArray("history")?.let { a -> (0 until a.length()).map { a.getJSONArray(it).getDouble(1) } } ?: emptyList()
        val profit = gc.state.optJSONArray("days_hist")?.let { a -> (0 until a.length()).map { a.getJSONArray(it) } }?.takeLast(365) ?: emptyList()
        val annualRev = profit.sumOf { it.getDouble(1) } * 365.0 / profit.size.coerceAtLeast(1)
        val annualProfit = profit.sumOf { it.getDouble(1) - it.getDouble(2) } * 365.0 / profit.size.coerceAtLeast(1)
        val cap = stock.d("price") * shares
        Panel("${stock.optString("ticker")} · ${stock.optString("exchange")}") {
            LineChart(listOf(hist to Pal.accent), zeroLine = false)
            Row {
                Stat("Цена", "$%.2f".format(stock.d("price")))
                Stat("Капитализация", gc.money(cap))
                Stat("P/E", if (annualProfit > 0) "%.1f".format(cap / annualProfit) else "—")
                Stat("P/S", if (annualRev > 0) "%.1f".format(cap / annualRev) else "—")
                Stat("Дивиденд/акция/год", "$%.2f".format(stock.d("dividend_per_share")))
                Stat("Настроения", "%+.0f%%".format(stock.d("sentiment") * 100), if (stock.d("sentiment") >= 0) Pal.good else Pal.bad)
            }
            Dim("Аналитики: " + when { stock.d("sentiment") > 0.15 -> "«Покупать»"; stock.d("sentiment") < -0.15 -> "«Продавать»"; else -> "«Держать»" })
            var amt by remember { mutableDoubleStateOf(1e6) }
            var cnt by remember { mutableDoubleStateOf(shares * 0.05) }
            var div by remember { mutableDoubleStateOf(stock.d("dividend_per_share")) }
            Row(verticalAlignment = Alignment.CenterVertically) {
                NumField("Сумма выкупа, $", amt, Modifier.width(170.dp)) { amt = it }
                Btn("Обратный выкуп") { gc.cmd("buyback", "amount" to amt) }
                NumField("Новых акций", cnt, Modifier.width(170.dp)) { cnt = it }
                Btn("Допэмиссия") { gc.cmd("issue_shares", "count" to cnt) }
                NumField("Дивиденд $/акция/год", div, Modifier.width(170.dp)) { div = it }
                Btn("Установить") { gc.cmd("dividend", "per_share" to div) }
            }
        }
    } else {
        var ex by remember { mutableStateOf("nasdaq") }
        var floatPct by remember { mutableFloatStateOf(0.2f) }
        var price by remember { mutableDoubleStateOf(0.0) }
        Panel("Выход на IPO") {
            Picture("ex_$ex", Modifier.fillMaxWidth().height(150.dp))
            Dim("Нужны финансист и юрист. Минимальная оценка зависит от биржи. Цена 0 = справедливая цена по оценке. Завышенная цена снизит спрос.")
            Choice("Биржа", gc.catalog.optJSONArray("exchanges")?.objs()?.map { it.optString("id") to "${it.optString("name")} (от ${gc.money(it.d("min_valuation"))})" } ?: emptyList(), ex) { ex = it }
            Text("Доля в свободном обращении: %.0f%%".format(floatPct * 100), color = Pal.text, fontSize = 14.sp)
            Slider(floatPct, { floatPct = it }, valueRange = 0.05f..0.6f)
            Row(verticalAlignment = Alignment.CenterVertically) {
                NumField("Цена размещения, $", price, Modifier.width(180.dp)) { price = it }
                Dim("Справедливая: $%.2f".format(gc.state.d("valuation") / shares.coerceAtLeast(1.0)))
            }
            Btn("Провести IPO", color = Pal.good) { gc.cmd("ipo", "exchange" to ex, "float_pct" to floatPct.toDouble(), "price" to price) }
        }
        Panel("Предложения венчурных инвесторов") {
            val offers = stock.optJSONArray("offers")?.objs() ?: emptyList()
            if (offers.isEmpty()) Dim("Пока нет предложений. Растите репутацию и выручку.")
            offers.forEachIndexed { i, o ->
                Row(verticalAlignment = Alignment.CenterVertically) {
                    Text("${o.optString("investor")}: ${gc.money(o.d("amount"))} при pre-money ${gc.money(o.d("pre_money"))} (%.1f%%)".format(o.d("amount") / (o.d("pre_money") + o.d("amount")) * 100), fontSize = 14.sp, color = Pal.text, modifier = Modifier.weight(1f))
                    Btn("Принять", color = Pal.good) { gc.cmd("accept_round", "idx" to i) }
                }
            }
        }
    }
}

// ================================================================ Competitors
@Composable
fun CompetitorsSection(gc: GameController) {
    Panel("Компании отрасли") {
        Dim("Показаны только компании, уже основанные к текущей дате игры — остальные появятся в свой исторический год. Профили и оценки — по публичным данным (приблизительно); GPU, качество моделей и релизы — симуляция. Данные собраны: ${gc.catalog.optString("accessed")}.")
    }
    val all = gc.catalog.optJSONArray("companies")?.objs() ?: emptyList()
    val upcoming = all.count { !it.getJSONObject("state").optBoolean("active") && !it.getJSONObject("state").optBoolean("acquired_by_player") }
    if (upcoming > 0) Dim("Ещё не основано: $upcoming компаний.")
    all.filter { it.getJSONObject("state").optBoolean("active") || it.getJSONObject("state").optBoolean("acquired_by_player") }
        .sortedByDescending { it.dn("real_val") ?: 0.0 }.forEach { e ->
        val i = e.getJSONObject("info")
        val s = e.getJSONObject("state")
        val active = s.optBoolean("active")
        Panel {
            Row(verticalAlignment = Alignment.CenterVertically) {
                val ctx = LocalContext.current
                if (hasImage(ctx, "co_${i.optString("id")}_logo")) Picture("co_${i.optString("id")}_logo", Modifier.size(width = 110.dp, height = 56.dp), fit = ContentScale.Fit, credit = false, bgWhite = true)
                else Logo(i.optString("name").take(2).uppercase(), if (active) Pal.accent else Pal.line, 48)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(i.optString("name") + if (s.optBoolean("acquired_by_player")) " (поглощена вами)" else if (!active) " (ещё не основана)" else "", fontSize = 16.sp, color = Pal.text)
                    Dim("${i.optString("country")} · основана ${i.optInt("founded")} · ${i.optString("hq")} · ${i.optString("site")}")
                }
                if (active) Column(horizontalAlignment = Alignment.End) {
                    val rv = e.dn("real_val")
                    Text(if (rv != null) gc.money(rv) else "—", color = Pal.violet, fontSize = 15.sp)
                    Text(e.optString("val_note"), fontSize = 11.sp, color = Pal.dim, modifier = Modifier.widthIn(max = 220.dp))
                }
            }
            Picture("co_${i.optString("id")}", Modifier.fillMaxWidth().height(170.dp).padding(vertical = 6.dp))
            KV("Основатели", i.optString("founders"))
            KV("Направление", i.optString("focus"))
            KV("Продукты", i.optString("products"))
            KV("Известные модели", i.optString("models"))
            val listed = i.optJSONArray("listed")
            KV("Биржа", if (listed != null) "${listed.getString(0)} с ${listed.getInt(1)}" else if (s.optBoolean("listed")) "${s.optString("exchange")} (симуляция)" else "Частная")
            if (active) {
                KV("Ускорителей (симуляция)", num(s.d("gpus"), 0))
                KV("Сотрудников (симуляция)", num(s.d("staff"), 0))
                KV("Качество моделей (симуляция)", "%.1f%%".format(s.d("quality") * 100))
                KV("Отношения с вами", "%.0f".format(s.d("relation")))
            }
        }
    }
}

// ================================================================ Contacts
@Composable
fun ContactsSection(gc: GameController) {
    val c = gc.catalog
    Panel("Университеты — совместные исследования") {
        c.optJSONArray("universities")?.strs()?.forEach { u -> Row(verticalAlignment = Alignment.CenterVertically) { Picture(uniImage(u), Modifier.size(width = 72.dp, height = 52.dp), credit = false); Spacer(Modifier.width(10.dp)); Text(u, Modifier.weight(1f), color = Pal.text, fontSize = 14.sp); Btn("Предложить") { gc.cmd("deal", "target" to u, "kind" to "joint_research") } } }
    }
    Panel("Производители оборудования") {
        listOf("nvidia" to "NVIDIA", "amd" to "AMD", "intel" to "Intel").forEach { (id, n) -> Row(verticalAlignment = Alignment.CenterVertically) { Text(n, Modifier.weight(1f), color = Pal.text, fontSize = 14.sp); Btn("Контракт на поставку") { gc.cmd("deal", "target" to id, "kind" to "supply") } } }
    }
    Panel("Облачные провайдеры") {
        val clouds = c.optJSONArray("clouds")?.strs() ?: emptyList()
        if (clouds.isEmpty()) Dim("Облачных провайдеров ещё нет (AWS EC2 — 2006).")
        clouds.forEach { u -> Row(verticalAlignment = Alignment.CenterVertically) { Text(u, Modifier.weight(1f), color = Pal.text, fontSize = 14.sp); Btn("Скидка на аренду") { gc.cmd("deal", "target" to u, "kind" to "cloud") } } }
    }
    Panel("Венчурные фонды") {
        Dim("Предложения инвестиций приходят ежемесячно (раздел «Биржа»). Активные фонды: ${c.optJSONArray("vcs")?.strs()?.joinToString() ?: "—"}")
    }
    Panel("Правительства") { Btn("Участвовать в госзакупке") { gc.cmd("deal", "target" to "gov", "kind" to "government") } }
    Panel("ИИ-компании: лицензирование и поглощение") {
        c.optJSONArray("companies")?.objs()?.filter { it.getJSONObject("state").optBoolean("active") }?.forEach { e ->
            val price = (e.dn("real_val") ?: e.getJSONObject("state").d("valuation")) * 1.3
            val i = e.getJSONObject("info")
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text(i.optString("name"), Modifier.weight(1f), color = Pal.text, fontSize = 14.sp)
                Btn("Лицензировать технологию") { gc.cmd("deal", "target" to i.optString("id"), "kind" to "license") }
                Btn("Купить (${gc.money(price)})", color = Pal.violet) { gc.cmd("deal", "target" to i.optString("id"), "kind" to "acquire") }
            }
        }
    }
}

// ================================================================ Events
@Composable
fun EventsSection(gc: GameController) {
    var filter by remember { mutableStateOf("all") }
    val news = (gc.state.optJSONArray("news")?.objs() ?: emptyList()).reversed().filter { filter == "all" || (filter == "real" && it.optBoolean("real")) || it.optString("kind") == filter }
    Column(Modifier.fillMaxSize()) {
        Choice("Фильтр", listOf("all" to "Все", "real" to "★ Исторические", "market" to "Рынок", "competitor" to "Конкуренты", "model" to "Модели", "research" to "Исследования", "finance" to "Финансы", "legal" to "Право"), filter) { filter = it }
        LazyColumn(Modifier.fillMaxSize()) {
            items(news) { n ->
                Panel {
                    Text("${GameController.dateOf(n.optLong("day"))} · ${n.optString("title")}", color = if (n.optBoolean("real")) Pal.warn else Pal.text, fontSize = 15.sp)
                    Dim(n.optString("text"))
                }
            }
        }
    }
}

// ================================================================ Settings
@Composable
fun SettingsSection(gc: GameController) {
    Panel("Валюта") {
        Choice("Отображение", GameController.CURRENCIES.keys.map { it to it }, gc.currency) { gc.currency = it; gc.cmd("currency", "code" to it) }
        Dim("Курсы фиксированные (упрощение игры).")
    }
    Panel("Масштаб интерфейса") {
        Text("%.0f%%".format(gc.uiScale * 100), color = Pal.text)
        Slider(gc.uiScale, { gc.setScale(it) }, valueRange = 0.7f..1.4f)
    }
    Panel("Скорость симуляции") {
        Choice("Скорость", SPEEDS.map { it to if (it == 0) "Пауза" else "${it}x" }, gc.speed) { gc.speed = it }
        Dim("1x = 1 игровой день в секунду. Автосохранение каждые 30 игровых дней и при сворачивании.")
    }
    Panel("Сохранения") {
        listOf("1", "2", "3", "4", "5").forEach { slot ->
            Row(verticalAlignment = Alignment.CenterVertically) {
                Text("Слот $slot: ${gc.slotInfo(slot) ?: "пусто"}", color = Pal.text, fontSize = 14.sp, modifier = Modifier.weight(1f))
                Btn("Сохранить") { gc.save(slot) }
                if (gc.slotInfo(slot) != null) Btn("Загрузить", color = Pal.panel2) { gc.load(slot) }
            }
        }
        Btn("Выйти в главное меню", color = Pal.bad) { gc.exitToMenu() }
    }
    Panel("Источники изображений") {
        val ctx = LocalContext.current
        val cr = Images.credits(ctx)
        Dim("Все изображения — Wikimedia Commons, свободные лицензии. Для каждого указаны автор, лицензия и страница файла.")
        cr.keys().asSequence().sorted().forEach { k ->
            val c = cr.getJSONObject(k)
            Text("${c.optString("file")} — ${c.optString("author").take(80)} · ${c.optString("license")}", fontSize = 12.sp, color = Pal.text)
            Text(c.optString("page"), fontSize = 11.sp, color = Pal.dim)
        }
    }
    Panel("Тема") {
        Choice("Оформление", listOf(true to "Тёмная", false to "Светлая"), Pal.dark) { gc.setDark(it) }
    }
    Panel("Об игре") {
        Dim("Ядро симуляции: Rust (JNI). Интерфейс: Kotlin + Jetpack Compose. Работает полностью офлайн.")
        Dim("Модель качества: Chinchilla scaling law (Hoffmann et al., 2022) с игровыми модификаторами. Результаты бенчмарков — симуляция.")
    }
}

fun uniImage(name: String) = "un_" + when {
    name.startsWith("MIT") -> "mit"; name.startsWith("Stanford") -> "stanford"; name.startsWith("Carnegie") -> "cmu"
    name.startsWith("University of Toronto") -> "toronto"; name.startsWith("University of Oxford") -> "oxford"; name.startsWith("ETH") -> "eth"
    name.startsWith("Tsinghua") -> "tsinghua"; name.startsWith("МФТИ") -> "mipt"; else -> "berkeley"
}
