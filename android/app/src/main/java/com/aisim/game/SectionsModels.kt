@file:OptIn(androidx.compose.foundation.layout.ExperimentalLayoutApi::class)

package com.aisim.game

import androidx.compose.foundation.layout.*
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.layout.ContentScale
import org.json.JSONArray
import org.json.JSONObject

// ---------------------------------------------------------------- model builder field specs
sealed class F(val key: String, val label: String) {
    class Num(key: String, label: String) : F(key, label)
    class Int_(key: String, label: String) : F(key, label)
    class Opt(key: String, label: String, val options: List<Pair<String, String>>) : F(key, label)
    class Bool(key: String, label: String) : F(key, label)
    class Txt(key: String, label: String) : F(key, label)
}

val GROUPS: List<Pair<String, List<F>>> = listOf(
    "Архитектура" to listOf(
        F.Int_("layers", "Количество слоёв"), F.Int_("hidden", "Hidden dimension"), F.Int_("heads", "Attention heads"),
        F.Int_("kv_heads", "KV heads (GQA)"), F.Num("ffn_mult", "FFN множитель"), F.Int_("context", "Context window, tokens"),
        F.Int_("vocab", "Vocabulary size"),
        F.Opt("tokenizer", "Тип токенизатора", listOf("char" to "Символьный", "word" to "Словарный", "bpe" to "BPE", "sentencepiece" to "SentencePiece", "tiktoken" to "tiktoken-BPE")),
        F.Bool("moe", "Mixture of Experts"), F.Int_("experts", "Количество экспертов"), F.Int_("active_experts", "Активных экспертов на токен"),
    ),
    "Данные" to listOf(
        F.Num("train_tokens_b", "Обучающих токенов, млрд (всего с эпохами)"), F.Num("images_m", "Изображений, млн"),
        F.Num("video_hours", "Видео, часов"), F.Num("audio_hours", "Аудио, часов"), F.Txt("languages", "Языковой состав"),
        F.Num("synthetic_share", "Доля синтетических данных (0–1)"), F.Num("data_filtering", "Уровень фильтрации/очистки (0–1)"),
        F.Bool("dedup", "Дедупликация"), F.Bool("use_custom", "Использовать собственные данные"),
    ),
    "Обучение" to listOf(
        F.Num("epochs", "Количество эпох"), F.Num("batch_tokens_m", "Batch size, млн токенов"), F.Num("lr", "Learning rate"),
        F.Num("warmup_pct", "Warmup, % шагов"), F.Opt("schedule", "LR schedule", listOf("cosine" to "Cosine", "linear" to "Linear", "wsd" to "WSD", "constant" to "Constant")),
        F.Opt("optimizer", "Optimizer", listOf("sgd" to "SGD", "adam" to "Adam", "adamw" to "AdamW", "adafactor" to "Adafactor", "lion" to "Lion")),
        F.Num("weight_decay", "Weight decay"), F.Num("dropout", "Dropout"), F.Num("grad_clip", "Gradient clipping"),
        F.Opt("precision", "Precision", listOf("fp32" to "FP32", "fp16" to "FP16", "bf16" to "BF16", "fp8" to "FP8")),
        F.Int_("grad_accum", "Gradient accumulation"), F.Bool("grad_ckpt", "Gradient checkpointing"),
    ),
    "Дообучение и alignment" to listOf(
        F.Opt("finetune", "Fine-tuning", listOf("none" to "Нет", "sft" to "SFT", "instruct" to "Instruct", "domain" to "Доменный")),
        F.Opt("rl", "Reinforcement Learning", listOf("none" to "Нет", "rlhf" to "RLHF", "rlaif" to "RLAIF", "reasoning" to "RL на рассуждениях")),
        F.Opt("pref_opt", "Preference Optimization", listOf("none" to "Нет", "dpo" to "DPO", "ppo" to "PPO", "kto" to "KTO")),
        F.Num("alignment", "Сила alignment (0–1)"), F.Num("safety", "Параметры безопасности (0–1)"),
        F.Opt("moderation", "Модерация", listOf("strict" to "Строгая", "moderate" to "Умеренная", "minimal" to "Минимальная", "custom" to "Пользовательская")),
        F.Bool("adult", "Разрешить контент 18+ (если законно в стране и по лицензиям данных)"),
    ),
    "Инференс и продукт" to listOf(
        F.Opt("quant", "Квантизация", listOf("none" to "Нет", "int8" to "INT8", "int4" to "INT4")),
        F.Int_("max_context", "Максимальный контекст при инференсе"), F.Num("temperature", "Temperature"), F.Num("top_p", "Top-p"),
        F.Num("target_tps", "Целевая скорость, tokens/s"),
        F.Opt("multimodality", "Уровень мультимодальности", listOf("0" to "Нет", "1" to "Изображения", "2" to "+Аудио", "3" to "+Видео")),
        F.Opt("specialization", "Специализация", listOf("general" to "Общая", "chat" to "Чат", "code" to "Код", "math" to "Математика", "science" to "Наука")),
        F.Opt("license", "Лицензия модели", listOf("proprietary" to "Проприетарная", "apache-2.0" to "Apache 2.0", "mit" to "MIT", "llama-like" to "Community", "cc-by-nc" to "CC BY-NC", "research" to "Только исследования")),
        F.Opt("weight_format", "Формат весов", listOf("binary" to "Бинарный", "pytorch" to "PyTorch .pt", "safetensors" to "safetensors", "gguf" to "GGUF", "onnx" to "ONNX")),
    ),
    "Генерация изображений/видео" to listOf(
        F.Int_("resolution", "Разрешение, px"), F.Int_("diffusion_steps", "Шагов генерации"), F.Int_("imgs_per_req", "Изображений за запрос"),
        F.Opt("styles", "Стили", listOf("photo" to "Фото", "art" to "Арт", "anime" to "Аниме", "3d" to "3D", "universal" to "Универсальный")),
        F.Opt("out_formats", "Форматы", listOf("PNG" to "PNG", "JPEG" to "JPEG", "WEBP" to "WEBP", "MP4" to "MP4")),
    ),
)

fun presetCfg(gc: GameController, size: Int): JSONObject {
    val done = gc.state.optJSONArray("research_done")?.strs()?.toSet() ?: emptySet()
    val year = gc.summary.optInt("year")
    val arch = when { "transformer" in done -> "transformer"; "lstm" in done -> "lstm"; else -> "mlp" }
    val (l, h, hd) = when (size) { 0 -> Triple(4, 256, 4); 1 -> Triple(12, 768, 12); 2 -> Triple(32, 4096, 32); else -> Triple(80, 8192, 64) }
    val tokens = when (size) { 0 -> 0.05; 1 -> 10.0; 2 -> 1000.0; else -> 15000.0 }
    val prec = when { "fp8" in done && size >= 2 -> "bf16"; "mixedprec" in done -> "bf16"; else -> "fp32" }
    val freeDev = gc.catalog.optJSONArray("devices")?.objs()?.filter { it.optInt("free") > 0 }?.maxByOrNull { it.getJSONObject("d").d("fp32") + it.getJSONObject("d").d("bf16") }
    return JSONObject()
        .put("name", "Model-${(gc.state.optJSONArray("models")?.length() ?: 0) + 1}").put("mtype", "llm").put("arch", arch)
        .put("layers", l).put("hidden", h).put("heads", hd).put("kv_heads", hd).put("ffn_mult", 4.0).put("context", if (arch == "transformer") 2048 else 128)
        .put("vocab", if (arch == "transformer") 50000 else 10000).put("tokenizer", if (arch == "transformer") "bpe" else "word")
        .put("moe", false).put("experts", 8).put("active_experts", 2)
        .put("train_tokens_b", tokens).put("datasets", JSONArray(gc.state.optJSONArray("datasets")?.strs()?.filter { it in setOf("wiki", "pile", "fineweb", "cc", "hf", "redpajama", "github") } ?: emptyList<String>()))
        .put("use_custom", true).put("images_m", 0.0).put("video_hours", 0.0).put("audio_hours", 0.0).put("languages", "EN")
        .put("data_types", JSONArray(listOf("text"))).put("synthetic_share", 0.0).put("data_filtering", 0.5).put("dedup", true)
        .put("epochs", 1.0).put("batch_tokens_m", if (size >= 2) 4.0 else 0.25).put("lr", if (size >= 2) 0.0003 else 0.001).put("warmup_pct", 1.0)
        .put("schedule", "cosine").put("optimizer", if (year >= 2015) "adamw" else "sgd").put("weight_decay", 0.1).put("dropout", 0.0).put("grad_clip", 1.0)
        .put("precision", prec).put("quant", "none").put("grad_accum", 4).put("grad_ckpt", size >= 2)
        .put("finetune", "none").put("rl", "none").put("pref_opt", "none").put("alignment", 0.3)
        .put("max_context", if (arch == "transformer") 2048 else 128).put("temperature", 0.7).put("top_p", 0.95).put("target_tps", 20.0)
        .put("multimodality", 0).put("specialization", "general").put("safety", 0.5).put("moderation", "moderate").put("adult", false)
        .put("license", "proprietary").put("weight_format", "safetensors").put("resolution", 256).put("diffusion_steps", 50).put("imgs_per_req", 1)
        .put("styles", "photo").put("out_formats", "PNG")
        .put("device", freeDev?.getJSONObject("d")?.optString("id") ?: "").put("device_count", freeDev?.optInt("free") ?: 1)
}

@Composable
fun ModelBuilderSection(gc: GameController) {
    var cfg by remember { mutableStateOf(presetCfg(gc, 0)) }
    var ver by remember { mutableIntStateOf(0) }
    val plan = remember(ver, gc.summary.optLong("day") / 7) {
        gc.let { JSONObject(Core.command(JSONObject().put("cmd", "estimate_model").put("cfg", cfg).toString())).optJSONObject("plan") ?: JSONObject() }
    }
    fun set(k: String, v: Any) { cfg.put(k, v); cfg = JSONObject(cfg.toString()); ver++ }
    val types = gc.catalog.optJSONArray("model_types")?.objs() ?: emptyList()
    val archs = gc.catalog.optJSONArray("archs")?.objs() ?: emptyList()
    val done = gc.state.optJSONArray("research_done")?.strs()?.toSet() ?: emptySet()

    Row {
        Column(Modifier.weight(1.5f)) {
            Panel("Конструктор модели") {
                Row(verticalAlignment = Alignment.CenterVertically) {
                    TextIn("Название", cfg.optString("name"), Modifier.width(200.dp)) { set("name", it) }
                    Btn("Мини", color = Pal.panel2) { cfg = presetCfg(gc, 0); ver++ }
                    Btn("Малая", color = Pal.panel2) { cfg = presetCfg(gc, 1); ver++ }
                    Btn("Большая", color = Pal.panel2) { cfg = presetCfg(gc, 2); ver++ }
                    Btn("Фронтир", color = Pal.panel2) { cfg = presetCfg(gc, 3); ver++ }
                }
                Choice("Тип модели", types.map { it.optString("id") to (it.optString("name") + if (it.optString("req") !in done) " 🔒" else "") }, cfg.optString("mtype")) { set("mtype", it) }
                Choice("Архитектура", archs.filter { a -> a.optJSONArray("types")?.strs()?.contains(cfg.optString("mtype")) == true }
                    .map { it.optString("id") to (it.optString("name") + if (it.optString("req") !in done) " 🔒" else "") }, cfg.optString("arch")) { set("arch", it) }
            }
            Panel("Датасеты") {
                val owned = gc.state.optJSONArray("datasets")?.strs() ?: emptyList()
                val sel = cfg.optJSONArray("datasets")?.strs()?.toMutableSet() ?: mutableSetOf()
                val dsAll = gc.catalog.optJSONArray("datasets")?.objs() ?: emptyList()
                Choice("Подключённые (нажмите, чтобы включить/выключить)", dsAll.filter { it.getJSONObject("d").optString("id") in owned }.map { it.getJSONObject("d").optString("id") to it.getJSONObject("d").optString("name") + if (it.getJSONObject("d").optString("id") in sel) " ✓" else "" }, "") { id ->
                    if (id in sel) sel.remove(id) else sel.add(id)
                    set("datasets", JSONArray(sel.toList()))
                }
                val dt = cfg.optJSONArray("data_types")?.strs()?.toMutableSet() ?: mutableSetOf()
                Choice("Типы данных", listOf("text", "code", "math", "dialog", "image", "audio", "video").map { it to it + if (it in dt) " ✓" else "" }, "") { t ->
                    if (t in dt) dt.remove(t) else dt.add(t); set("data_types", JSONArray(dt.toList()))
                }
                Dim("Собственные данные: ${"%.3f".format(gc.state.d("custom_text_b"))} млрд токенов, ${"%.2f".format(gc.state.d("custom_images_m"))} млн изображений, ${"%.0f".format(gc.state.d("custom_audio_h"))} ч аудио")
            }
            Panel("Оборудование для обучения") {
                val devs = gc.catalog.optJSONArray("devices")?.objs()?.filter { it.optInt("owned") + it.optInt("rented") > 0 } ?: emptyList()
                if (devs.isEmpty()) Dim("Нет устройств: купите или арендуйте в разделе «Оборудование».")
                Choice("Устройство", devs.map { it.getJSONObject("d").optString("id") to "${it.getJSONObject("d").optString("name")} (своб. ${it.optInt("free")})" }, cfg.optString("device")) { set("device", it) }
                NumField("Количество устройств", cfg.optDouble("device_count", 1.0), Modifier.width(200.dp)) { set("device_count", it.toInt().coerceAtLeast(1)) }
            }
            GROUPS.forEach { (g, fields) ->
                Panel(g) {
                    FlowRow {
                        fields.forEach { f ->
                            when (f) {
                                is F.Num -> NumField(f.label, cfg.optDouble(f.key, 0.0), Modifier.width(210.dp)) { set(f.key, it) }
                                is F.Int_ -> NumField(f.label, cfg.optInt(f.key, 0).toDouble(), Modifier.width(210.dp)) { set(f.key, it.toInt().coerceAtLeast(0)) }
                                is F.Bool -> Toggle(f.label, cfg.optBoolean(f.key)) { set(f.key, it) }
                                is F.Txt -> TextIn(f.label, cfg.optString(f.key), Modifier.width(210.dp)) { set(f.key, it) }
                                is F.Opt -> Box(Modifier.fillMaxWidth()) {
                                    Choice(f.label, f.options, if (f.key == "multimodality") cfg.optInt(f.key).toString() else cfg.optString(f.key)) {
                                        if (f.key == "multimodality") set(f.key, it.toInt()) else set(f.key, it)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        Column(Modifier.weight(1f)) {
            Panel("Расчёт обучения") {
                KV("Параметров всего", params(plan.d("params_total")))
                KV("Активных параметров", params(plan.d("params_active")))
                KV("Размер весов", bytesGB(plan.d("weights_gb")))
                KV("Объём данных (token-экв.)", num(plan.d("data_tokens")))
                KV("Уникальных нужно / доступно", "${num(plan.d("unique_tokens_needed"))} / ${num(plan.d("unique_tokens_avail"))}")
                KV("Вычисления", "%.3e FLOP".format(plan.d("flops")))
                KV("Память на устройство", "${bytesGB(plan.d("mem_per_device_gb"))} из ${bytesGB(plan.d("mem_device_gb"))}", if (plan.d("mem_per_device_gb") > plan.d("mem_device_gb")) Pal.bad else Pal.text)
                KV("Пик устройства", tflopsStr(plan.d("peak_tflops")) + " (${plan.optString("precision_used").uppercase()})")
                KV("MFU (реальная/пиковая)", "%.0f%%".format(plan.d("mfu") * 100))
                KV("Фактическая скорость", flops(plan.d("throughput_flops")))
                KV("Скорость обучения", "${num(plan.d("tokens_per_sec"))} tokens/s")
                KV("Время обучения", if (plan.d("days") > 1e6) "∞" else "%.1f дней".format(plan.d("days")))
                KV("Мощность", power(plan.d("power_kw")))
                KV("Энергия", energy(plan.d("energy_mwh")))
                KV("Стоимость электроэнергии", gc.money(plan.d("energy_cost")))
                KV("Скорость генерации", "%.1f tokens/s".format(plan.d("inference_tps")))
                KV("Задержка на токен", "%.1f ms".format(plan.d("latency_ms")))
                KV("Прогноз loss", "%.3f".format(plan.d("est_loss")))
                Dim("Аренда облака списывается ежедневно в разделе финансов.")
            }
            val errors = plan.optJSONArray("errors")?.strs() ?: emptyList()
            val warnings = plan.optJSONArray("warnings")?.strs() ?: emptyList()
            if (errors.isNotEmpty() || warnings.isNotEmpty()) Panel("Проверка") {
                errors.forEach { Text("✗ $it", color = Pal.bad, fontSize = 14.sp) }
                warnings.forEach { Text("! $it", color = Pal.warn, fontSize = 14.sp) }
            }
            Btn("Начать обучение", enabled = errors.isEmpty(), color = Pal.good) { gc.cmd(JSONObject().put("cmd", "start_model").put("cfg", cfg)); ver++ }
            Panel("Мои модели") {
                gc.state.optJSONArray("models")?.objs()?.reversed()?.forEach { m ->
                    val c = m.getJSONObject("cfg")
                    Text("${c.optString("name")} · ${c.optString("mtype")} · ${params(m.getJSONObject("plan").d("params_total"))}", fontSize = 14.sp, color = Pal.text)
                    when (m.optString("status")) {
                        "training" -> { Bar(m.d("progress"), Pal.violet); Btn("Остановить", color = Pal.bad) { gc.cmd("cancel_model", "id" to m.optInt("id")) } }
                        "done" -> Dim("Готова · качество %.1f%% (симуляция) · loss %.3f".format((m.optJSONObject("eval")?.d("quality") ?: 0.0) * 100, m.optJSONObject("eval")?.d("loss") ?: 0.0))
                        else -> Dim("Отменена")
                    }
                    Row {
                        Btn("Копировать настройки", color = Pal.panel2) { cfg = JSONObject(c.toString()).put("name", c.optString("name") + "-v2"); ver++ }
                    }
                }
            }
        }
    }
}

// ================================================================ Datasets
@Composable
fun DatasetsSection(gc: GameController) {
    var amount by remember { mutableDoubleStateOf(1.0) }
    Panel("Собственные данные") {
        Row(verticalAlignment = Alignment.CenterVertically) {
            NumField("Объём", amount, Modifier.width(140.dp)) { amount = it }
            Btn("Собрать текст (млрд токенов)") { gc.cmd("data_job", "kind" to "collect_text", "amount" to amount) }
            Btn("Синтетика (млрд токенов)", color = Pal.violet) { gc.cmd("data_job", "kind" to "synth_text", "amount" to amount) }
            Btn("Изображения (млн)") { gc.cmd("data_job", "kind" to "collect_images", "amount" to amount) }
            Btn("Аудио (часов)") { gc.cmd("data_job", "kind" to "collect_audio", "amount" to amount) }
        }
        Dim("Очистка, фильтрация, дедупликация и объединение датасетов задаются в конструкторе модели (раздел «Данные»).")
        gc.state.optJSONArray("data_jobs")?.objs()?.forEach { j -> KV(j.optString("kind"), "${num(j.d("amount"))} · осталось ~%.0f дн. · ${gc.money(j.d("cost_day"))}/день".format(j.d("days_left"))) }
    }
    gc.catalog.optJSONArray("datasets")?.objs()?.forEach { e ->
        val d = e.getJSONObject("d")
        Panel {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Picture("ds_${d.optString("id")}", Modifier.size(width = 96.dp, height = 64.dp), fit = ContentScale.Fit, credit = false, bgWhite = true)
                Spacer(Modifier.width(12.dp))
                Column(Modifier.weight(1f)) {
                    Text(d.optString("name") + if (e.optBoolean("owned")) "  ✓ подключён" else "", fontSize = 16.sp, color = if (e.optBoolean("available")) Pal.text else Pal.dim)
                    Dim("${d.optString("site")} · ${d.optString("kind")} · с ${d.optInt("year")} · ${bytesGB(d.d("size_tb") * 1000)} · ${d.optString("format")} · языки: ${d.optString("langs")}")
                    val vol = if (d.d("tokens_b") > 0) "${num(d.d("tokens_b") * 1e9)} токенов" else "${num(d.d("items"))} ${if (d.optString("kind") == "audio") "часов" else "объектов"}"
                    Dim("Объём: $vol · качество ${"%.0f".format(d.d("quality") * 100)}% · стоимость лицензии ${gc.money(d.d("cost"))}")
                    Text("Лицензия: ${d.optString("license")} · Ограничения: ${d.optString("limits")}", fontSize = 13.sp, color = if (d.optBoolean("commercial_ok")) Pal.dim else Pal.warn)
                }
                if (e.optBoolean("available") && !e.optBoolean("owned")) Btn("Подключить") { gc.cmd("buy_dataset", "id" to d.optString("id")) }
            }
        }
    }
}
