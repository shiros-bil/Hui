package com.aisim.game

import android.content.Context
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

val SPEEDS = listOf(0, 1, 2, 5, 10, 25, 50, 100)

/** Owns the game loop (RTS time), save slots and the latest snapshots of the Rust state. */
class GameController(private val ctx: Context, private val scope: CoroutineScope) {
    var inGame by mutableStateOf(false)
    var summary by mutableStateOf(JSONObject())
    var state by mutableStateOf(JSONObject())
    var catalog by mutableStateOf(JSONObject())
    var ranking by mutableStateOf(JSONArray())
    var speed by mutableIntStateOf(0)
    var message by mutableStateOf<String?>(null)
    var uiScale by mutableFloatStateOf(1f)
    var currency by mutableStateOf("USD")
    private var loop: Job? = null
    private var lastAutosaveDay = 0L
    private val prefs = ctx.getSharedPreferences("settings", Context.MODE_PRIVATE)

    init {
        uiScale = prefs.getFloat("ui_scale", 1f)
        Pal.dark = prefs.getBoolean("dark", true)
    }

    fun setDark(v: Boolean) { Pal.dark = v; prefs.edit().putBoolean("dark", v).apply() }

    fun setScale(v: Float) { uiScale = v; prefs.edit().putFloat("ui_scale", v).apply() }

    private fun slotFile(slot: String) = File(ctx.filesDir, "save_$slot.json")
    fun slotInfo(slot: String): String? {
        val f = slotFile(slot)
        if (!f.exists()) return null
        return try {
            val j = JSONObject(f.readText())
            val day = j.getLong("day")
            "${j.getJSONObject("cfg").getString("company")} — ${dateOf(day)}"
        } catch (e: Exception) { "Повреждено" }
    }

    fun newGame(cfg: JSONObject) {
        summary = JSONObject(Core.newGame(cfg.toString()))
        afterLoad()
    }

    fun load(slot: String): Boolean {
        val f = slotFile(slot)
        if (!f.exists()) return false
        val r = JSONObject(Core.loadGame(f.readText()))
        if (r.has("error")) { message = r.getString("error"); return false }
        summary = r
        afterLoad()
        return true
    }

    private fun afterLoad() {
        refreshFull()
        currency = summary.optString("currency", "USD")
        lastAutosaveDay = summary.optLong("day")
        inGame = true
        speed = 0
        startLoop()
    }

    fun save(slot: String) {
        val data = Core.saveGame()
        scope.launch(Dispatchers.IO) { slotFile(slot).writeText(data) }
        if (slot != "auto") message = "Сохранено в слот $slot"
    }

    fun exitToMenu() { save("auto"); speed = 0; loop?.cancel(); inGame = false }

    fun refreshFull() {
        state = JSONObject(Core.query("state"))
        catalog = JSONObject(Core.query("catalog"))
        ranking = JSONArray(Core.query("ranking"))
        summary = JSONObject(Core.query("summary"))
    }

    fun cmd(obj: JSONObject, quiet: Boolean = false): JSONObject {
        val r = JSONObject(Core.command(obj.toString()))
        if (!quiet && r.has("msg")) message = r.getString("msg")
        refreshFull()
        return r
    }

    fun cmd(name: String, vararg kv: Pair<String, Any?>): JSONObject {
        val o = JSONObject().put("cmd", name)
        kv.forEach { (k, v) -> o.put(k, v) }
        return cmd(o)
    }

    private fun startLoop() {
        loop?.cancel()
        loop = scope.launch(Dispatchers.Default) {
            var acc = 0.0
            var lastRefresh = 0L
            while (isActive) {
                delay(100)
                val sp = speed
                if (sp > 0) {
                    acc += sp / 10.0
                    val d = acc.toInt()
                    if (d > 0) {
                        acc -= d
                        val s = JSONObject(Core.tick(d))
                        withContext(Dispatchers.Main) { summary = s }
                        val day = s.optLong("day")
                        if (day - lastAutosaveDay >= 30) {
                            lastAutosaveDay = day
                            val data = Core.saveGame()
                            withContext(Dispatchers.IO) { slotFile("auto").writeText(data) }
                        }
                        if (s.optBoolean("game_over")) withContext(Dispatchers.Main) { speed = 0; message = "Банкротство! Игра на паузе." }
                    }
                }
                val now = System.currentTimeMillis()
                if (sp > 0 && now - lastRefresh > 700) {
                    lastRefresh = now
                    val st = JSONObject(Core.query("state"))
                    val cat = JSONObject(Core.query("catalog"))
                    withContext(Dispatchers.Main) { state = st; catalog = cat }
                }
            }
        }
    }

    // ---------------- formatting (real units)
    fun money(usd: Double): String {
        val c = CURRENCIES[currency] ?: CURRENCIES["USD"]!!
        val v = usd * c.second
        val a = kotlin.math.abs(v)
        val (d, s) = when {
            a >= 1e12 -> 1e12 to " трлн"
            a >= 1e9 -> 1e9 to " млрд"
            a >= 1e6 -> 1e6 to " млн"
            a >= 1e3 -> 1e3 to " тыс."
            else -> 1.0 to ""
        }
        return "${c.first}${"%.2f".format(v / d)}$s"
    }

    companion object {
        /** Display rates vs USD (fixed game simplification, not live market data). */
        val CURRENCIES = linkedMapOf("USD" to ("$" to 1.0), "EUR" to ("€" to 0.92), "GBP" to ("£" to 0.79),
            "JPY" to ("¥" to 150.0), "RUB" to ("₽" to 90.0), "CNY" to ("CN¥" to 7.2))

        fun dateOf(day: Long): String {
            // inverse of days_from_civil (same algorithm as the Rust core)
            var z = day + 719468
            val era = (if (z >= 0) z else z - 146096) / 146097
            val doe = z - era * 146097
            val yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365
            val y = yoe + era * 400
            val doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
            val mp = (5 * doy + 2) / 153
            val d = doy - (153 * mp + 2) / 5 + 1
            val m = if (mp < 10) mp + 3 else mp - 9
            z = if (m <= 2) y + 1 else y
            return "%02d.%02d.%d".format(d, m, z)
        }
    }
}

// ---------------- unit formatting helpers
fun num(v: Double, digits: Int = 2): String {
    val a = kotlin.math.abs(v)
    return when {
        a >= 1e12 -> "%.${digits}f трлн".format(v / 1e12)
        a >= 1e9 -> "%.${digits}f млрд".format(v / 1e9)
        a >= 1e6 -> "%.${digits}f млн".format(v / 1e6)
        a >= 1e4 -> "%.1f тыс.".format(v / 1e3)
        a >= 100 -> "%.0f".format(v)
        else -> "%.${digits}f".format(v)
    }
}

fun params(v: Double): String = when {
    v >= 1e12 -> "%.2fT".format(v / 1e12)
    v >= 1e9 -> "%.2fB".format(v / 1e9)
    v >= 1e6 -> "%.2fM".format(v / 1e6)
    v >= 1e3 -> "%.1fK".format(v / 1e3)
    else -> "%.0f".format(v)
}

fun flops(v: Double): String = when {
    v >= 1e18 -> "%.2f EFLOPS".format(v / 1e18)
    v >= 1e15 -> "%.2f PFLOPS".format(v / 1e15)
    v >= 1e12 -> "%.2f TFLOPS".format(v / 1e12)
    v >= 1e9 -> "%.2f GFLOPS".format(v / 1e9)
    else -> "%.2f MFLOPS".format(v / 1e6)
}

fun tflopsStr(t: Double?): String = if (t == null) "Нет публичных данных" else when {
    t >= 1000 -> "%.2f PFLOPS".format(t / 1000)
    t >= 1 -> "%.1f TFLOPS".format(t)
    t >= 0.001 -> "%.1f GFLOPS".format(t * 1000)
    else -> "%.1f MFLOPS".format(t * 1e6)
}

fun bytesGB(gb: Double): String = when {
    gb >= 1e6 -> "%.2f PB".format(gb / 1e6)
    gb >= 1e3 -> "%.2f TB".format(gb / 1e3)
    gb >= 1 -> "%.1f GB".format(gb)
    else -> "%.0f MB".format(gb * 1000)
}

fun power(kw: Double): String = when {
    kw >= 1e3 -> "%.2f MW".format(kw / 1e3)
    kw >= 1 -> "%.1f kW".format(kw)
    else -> "%.0f W".format(kw * 1000)
}

fun energy(mwh: Double): String = when {
    mwh >= 1e3 -> "%.2f GWh".format(mwh / 1e3)
    mwh >= 1 -> "%.1f MWh".format(mwh)
    else -> "%.0f kWh".format(mwh * 1000)
}

fun JSONObject.d(k: String): Double = optDouble(k, 0.0).let { if (it.isNaN()) 0.0 else it }
fun JSONObject.dn(k: String): Double? = if (isNull(k) || !has(k)) null else optDouble(k)
fun JSONArray.objs(): List<JSONObject> = (0 until length()).map { getJSONObject(it) }
fun JSONArray.strs(): List<String> = (0 until length()).map { getString(it) }
