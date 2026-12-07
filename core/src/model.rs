//! AI model constructor: configuration (60+ settings), training plan (compute/memory/cost),
//! and quality evaluation via Chinchilla scaling law (Hoffmann et al. 2022) + game modifiers.
//! Benchmark results produced here are SIMULATION results, never real published scores.

use crate::data::{self, Device};
use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct ModelCfg {
    // Identity & architecture
    pub name: String,
    pub mtype: String,
    pub arch: String,
    pub layers: u32,
    pub hidden: u32,
    pub heads: u32,
    pub kv_heads: u32,
    pub ffn_mult: f64,
    pub context: u32,
    pub vocab: u32,
    pub tokenizer: String,
    pub moe: bool,
    pub experts: u32,
    pub active_experts: u32,
    // Data
    pub train_tokens_b: f64,
    pub datasets: Vec<String>,
    pub use_custom: bool,
    pub images_m: f64,
    pub video_hours: f64,
    pub audio_hours: f64,
    pub languages: String,
    pub data_types: Vec<String>,
    pub synthetic_share: f64,
    pub data_filtering: f64,
    pub dedup: bool,
    // Optimisation
    pub epochs: f64,
    pub batch_tokens_m: f64,
    pub lr: f64,
    pub warmup_pct: f64,
    pub schedule: String,
    pub optimizer: String,
    pub weight_decay: f64,
    pub dropout: f64,
    pub grad_clip: f64,
    pub precision: String,
    pub quant: String,
    pub grad_accum: u32,
    pub grad_ckpt: bool,
    // Post-training
    pub finetune: String,
    pub rl: String,
    pub pref_opt: String,
    pub alignment: f64,
    // Inference / product
    pub max_context: u32,
    pub temperature: f64,
    pub top_p: f64,
    pub target_tps: f64,
    pub multimodality: u32,
    pub specialization: String,
    pub safety: f64,
    pub moderation: String,
    pub adult: bool,
    pub license: String,
    pub weight_format: String,
    // Image / video generation specific
    pub resolution: u32,
    pub diffusion_steps: u32,
    pub imgs_per_req: u32,
    pub styles: String,
    pub out_formats: String,
    // Hardware assignment
    pub device: String,
    pub device_count: u32,
}

impl Default for ModelCfg {
    fn default() -> Self {
        Self {
            name: "Model-1".into(), mtype: "llm".into(), arch: "mlp".into(),
            layers: 2, hidden: 128, heads: 2, kv_heads: 2, ffn_mult: 4.0, context: 64, vocab: 2000,
            tokenizer: "word".into(), moe: false, experts: 8, active_experts: 2,
            train_tokens_b: 0.001, datasets: vec![], use_custom: true, images_m: 0.0, video_hours: 0.0, audio_hours: 0.0,
            languages: "EN".into(), data_types: vec!["text".into()], synthetic_share: 0.0, data_filtering: 0.3, dedup: true,
            epochs: 1.0, batch_tokens_m: 0.01, lr: 0.003, warmup_pct: 1.0, schedule: "cosine".into(),
            optimizer: "sgd".into(), weight_decay: 0.0, dropout: 0.1, grad_clip: 1.0,
            precision: "fp32".into(), quant: "none".into(), grad_accum: 1, grad_ckpt: false,
            finetune: "none".into(), rl: "none".into(), pref_opt: "none".into(), alignment: 0.0,
            max_context: 64, temperature: 0.7, top_p: 0.95, target_tps: 20.0, multimodality: 0,
            specialization: "general".into(), safety: 0.5, moderation: "moderate".into(), adult: false,
            license: "proprietary".into(), weight_format: "binary".into(),
            resolution: 256, diffusion_steps: 50, imgs_per_req: 1, styles: "photo".into(), out_formats: "PNG".into(),
            device: String::new(), device_count: 1,
        }
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Plan {
    pub params_total: f64,
    pub params_active: f64,
    pub weights_gb: f64,
    pub data_tokens: f64,
    pub unique_tokens_needed: f64,
    pub unique_tokens_avail: f64,
    pub flops: f64,
    pub mem_per_device_gb: f64,
    pub mem_device_gb: f64,
    pub peak_tflops: f64,
    pub precision_used: String,
    pub mfu: f64,
    pub throughput_flops: f64,
    pub tokens_per_sec: f64,
    pub days: f64,
    pub power_kw: f64,
    pub energy_mwh: f64,
    pub energy_cost: f64,
    pub rent_cost: f64,
    pub total_cost: f64,
    pub inference_tps: f64,
    pub latency_ms: f64,
    pub est_loss: f64,
    pub errors: Vec<String>,
    pub warnings: Vec<String>,
}

/// Inputs from game state needed for planning.
pub struct Ctx<'a> {
    pub year: i32,
    pub researched: &'a dyn Fn(&str) -> bool,
    pub free_devices: &'a dyn Fn(&str) -> u32,
    pub infra_bonus: f64,
    pub power_price: f64,
    pub pue: f64,
    pub custom_text_b: f64,
    pub custom_images_m: f64,
    pub custom_audio_h: f64,
    pub owned_datasets: &'a [String],
}

pub fn is_text_type(t: &str) -> bool { matches!(t, "llm" | "code" | "embed" | "science" | "multimodal") }

pub fn param_counts(c: &ModelCfg) -> (f64, f64) {
    let h = c.hidden as f64;
    let l = c.layers as f64;
    let kv_ratio = if c.heads > 0 { c.kv_heads.max(1) as f64 / c.heads as f64 } else { 1.0 };
    let attn = 2.0 * h * h + 2.0 * h * h * kv_ratio;
    let ffn = 2.0 * c.ffn_mult * h * h;
    let emb = c.vocab as f64 * h;
    let (ffn_total, ffn_active) = if c.moe {
        (ffn * c.experts.max(1) as f64, ffn * c.active_experts.clamp(1, c.experts.max(1)) as f64)
    } else { (ffn, ffn) };
    (l * (attn + ffn_total) + emb, l * (attn + ffn_active) + emb)
}

/// Data volume in "token-equivalents" processed during training.
pub fn data_tokens(c: &ModelCfg) -> f64 {
    let img_tok = 256.0 * (c.resolution as f64 / 256.0).powi(2);
    match c.mtype.as_str() {
        "image" | "vision" => c.images_m * 1e6 * img_tok * c.epochs,
        "video" => c.video_hours * 3600.0 * 1000.0 * c.epochs,
        "audio" | "speech" => c.audio_hours * 180_000.0 * c.epochs,
        "multimodal" => (c.train_tokens_b * 1e9) + c.images_m * 1e6 * img_tok * c.epochs,
        _ => c.train_tokens_b * 1e9,
    }
}

fn bytes_per(prec: &str) -> f64 { match prec { "fp32" => 4.0, "fp8" => 1.0, _ => 2.0 } }

pub fn plan(c: &ModelCfg, ctx: &Ctx) -> Plan {
    let mut p = Plan::default();
    let r = ctx.researched;
    // --- Validation of availability ---
    match data::MODEL_TYPES.iter().find(|t| t.id == c.mtype) {
        Some(t) if !r(t.req) => p.errors.push(format!("Тип модели требует исследования «{}»", research_name(t.req))),
        None => p.errors.push("Неизвестный тип модели".into()),
        _ => {}
    }
    match data::arch(&c.arch) {
        Some(a) => {
            if !r(a.req) { p.errors.push(format!("Архитектура требует исследования «{}»", research_name(a.req))); }
            if !a.types.contains(&c.mtype.as_str()) { p.errors.push(format!("Архитектура {} не подходит для этого типа", a.name)); }
        }
        None => p.errors.push("Неизвестная архитектура".into()),
    }
    if c.moe && !r("moe") { p.errors.push("MoE требует исследования Mixture of Experts".into()); }
    if c.heads == 0 || c.hidden % c.heads != 0 { p.errors.push("Hidden dimension должен делиться на число attention heads".into()); }
    if c.heads > 0 && c.kv_heads > 0 && c.heads % c.kv_heads != 0 { p.errors.push("Число heads должно делиться на число KV heads".into()); }
    if c.layers == 0 || c.hidden < 8 { p.errors.push("Слишком маленькая модель".into()); }
    match c.precision.as_str() {
        "fp16" | "bf16" if !r("mixedprec") => p.errors.push("FP16/BF16 требует исследования «Смешанная точность»".into()),
        "fp8" if !r("fp8") => p.errors.push("FP8 требует исследования «FP8 обучение»".into()),
        _ => {}
    }
    if matches!(c.quant.as_str(), "int8" | "int4") && !r("quant") { p.errors.push("Квантизация требует исследования Quantization".into()); }
    if c.rl == "rlhf" || matches!(c.pref_opt.as_str(), "dpo" | "kto") { if !r("rlhf") { p.errors.push("RLHF/DPO требует исследования RLHF".into()); } }
    if c.rl == "reasoning" && !r("reasoning") { p.errors.push("Reasoning RL требует исследования Reasoning".into()); }
    if c.rl == "rlaif" && !r("rl") { p.errors.push("RL требует исследования Reinforcement Learning".into()); }
    if c.synthetic_share > 0.0 && !r("synth") && c.synthetic_share > 0.3 { p.warnings.push("Без исследования Synthetic Data большая доля синтетики вызовет деградацию (model collapse)".into()); }
    if c.multimodality > 0 && !r("multimodal") { p.errors.push("Мультимодальность требует исследования Multimodal AI".into()); }
    if c.epochs <= 0.0 { p.errors.push("Количество эпох должно быть > 0".into()); }
    let need = |p: &mut Plan, ok: bool, what: &str, id: &str| if !ok { p.errors.push(format!("{} требует исследования «{}»", what, research_name(id))); };
    match c.optimizer.as_str() { "adam" | "adafactor" => need(&mut p, r("ml_adam"), "Оптимизатор", "ml_adam"), "adamw" | "lion" => need(&mut p, r("ml_adamw"), "Оптимизатор", "ml_adamw"), _ => {} }
    match c.tokenizer.as_str() { "bpe" | "tiktoken" => need(&mut p, r("llm_bpe"), "Токенизатор", "llm_bpe"), "sentencepiece" => need(&mut p, r("llm_sp"), "Токенизатор", "llm_sp"), _ => {} }
    if c.quant == "int4" { need(&mut p, r("inf_int4"), "INT4", "inf_int4"); }
    if matches!(c.pref_opt.as_str(), "dpo" | "kto") { need(&mut p, r("llm_dpo"), "DPO/KTO", "llm_dpo"); }
    if c.pref_opt == "ppo" { need(&mut p, r("rl_pg"), "PPO", "rl_pg"); }
    if c.finetune == "instruct" { need(&mut p, r("llm_instruct"), "Instruct-дообучение", "llm_instruct"); }

    // --- Size ---
    let (pt, pa) = param_counts(c);
    p.params_total = pt;
    p.params_active = pa;
    let infer_bytes = match c.quant.as_str() { "int8" => 1.0, "int4" => 0.5, _ => bytes_per(&c.precision) };
    p.weights_gb = pt * infer_bytes / 1e9;

    // --- Data ---
    let d = data_tokens(c);
    p.data_tokens = d;
    p.unique_tokens_needed = d / c.epochs.max(0.01) * (1.0 - c.synthetic_share.clamp(0.0, 0.9));
    let mut avail = 0.0;
    for id in &c.datasets {
        if let Some(ds) = data::dataset(id) {
            if !ctx.owned_datasets.contains(id) { p.errors.push(format!("Датасет {} не приобретён/не подключён", ds.name)); continue; }
            if ds.year > ctx.year { p.errors.push(format!("Датасет {} ещё не существует ({})", ds.name, ds.year)); continue; }
            if ds.license.contains("Некоммерч") && c.license != "cc-by-nc" && c.license != "research" {
                p.warnings.push(format!("{}: лицензия запрещает коммерческое использование — юридический риск", ds.name));
            }
            avail += match c.mtype.as_str() {
                "image" | "vision" if ds.kind == "image" => ds.items * 256.0 * (c.resolution as f64 / 256.0).powi(2),
                "audio" | "speech" if ds.kind == "audio" => ds.items * 180_000.0,
                "multimodal" => if ds.kind == "image" { ds.items * 256.0 } else { ds.tokens_b * 1e9 },
                "code" | "llm" | "embed" | "science" if ds.kind == "text" || ds.kind == "code" => ds.tokens_b * 1e9,
                _ => 0.0,
            };
        }
    }
    if c.use_custom {
        avail += match c.mtype.as_str() {
            "image" | "vision" => ctx.custom_images_m * 1e6 * 256.0 * (c.resolution as f64 / 256.0).powi(2),
            "audio" | "speech" => ctx.custom_audio_h * 180_000.0,
            "video" => ctx.custom_images_m * 1e6 * 256.0, // video frames collected as image corpus
            _ => ctx.custom_text_b * 1e9,
        };
    }
    p.unique_tokens_avail = avail;
    if p.unique_tokens_needed > avail * 1.0001 {
        p.errors.push(format!("Недостаточно данных: нужно {:.3e} уникальных token-экв., доступно {:.3e}", p.unique_tokens_needed, avail));
    }

    // --- Compute ---
    let attn_flops_per_tok = if is_text_type(&c.mtype) { 6.0 * c.layers as f64 * c.context as f64 * c.hidden as f64 } else { 0.0 };
    let mut flops = (6.0 * pa + attn_flops_per_tok) * d;
    if matches!(c.mtype.as_str(), "image" | "video" | "audio") { flops *= 1.0 + c.diffusion_steps as f64 / 1000.0; }
    if c.finetune != "none" { flops *= 1.02; }
    if c.rl != "none" { flops *= match c.rl.as_str() { "reasoning" => 1.15, _ => 1.05 }; }
    if c.pref_opt != "none" { flops *= 1.01; }
    p.flops = flops;

    let dev: Option<&Device> = data::device(&c.device);
    let Some(dev) = dev else {
        p.errors.push("Выберите оборудование для обучения".into());
        return finish_loss(p, c, ctx);
    };
    if dev.year > ctx.year { p.errors.push(format!("{} ещё не выпущен ({})", dev.name, dev.year)); }
    if !dev.ml_capable { p.errors.push(format!("{} не поддерживает программируемые вычисления", dev.name)); }
    let n = c.device_count.max(1);
    let free = (ctx.free_devices)(&c.device);
    if n > free { p.errors.push(format!("Свободно только {} × {}", free, dev.name)); }
    let (peak, used) = dev.peak_at(&c.precision);
    if used != c.precision && used != "none" { p.warnings.push(format!("{} не поддерживает {} — используется {}", dev.name, c.precision.to_uppercase(), used.to_uppercase())); }
    p.peak_tflops = peak;
    p.precision_used = used.into();

    // Memory: model states (weights+grads+optimizer) + activations.
    let state_bytes = match c.optimizer.as_str() { "sgd" => 8.0, "adafactor" => 10.0, "lion" => 12.0, _ => 16.0 }
        - if c.precision == "fp8" { 3.0 } else { 0.0 };
    let sharded = r("dist") && n > 1;
    let states = pt * state_bytes / if sharded { n as f64 } else { 1.0 };
    let micro_tokens = c.batch_tokens_m * 1e6 / (n as f64 * c.grad_accum.max(1) as f64);
    let act_per = if c.grad_ckpt { 2.0 } else { 17.0 } * bytes_per(used);
    let acts = micro_tokens * c.hidden as f64 * c.layers as f64 * act_per;
    let overhead = if dev.kind == data::DevKind::Cpu { 0.0 } else { 0.5e9 };
    p.mem_per_device_gb = (states + acts + overhead) / 1e9;
    p.mem_device_gb = dev.mem_gb;
    if p.mem_per_device_gb > dev.mem_gb {
        p.errors.push(format!("Не хватает памяти: нужно {:.1} GB на устройство, есть {:.1} GB{}", p.mem_per_device_gb, dev.mem_gb,
            if !sharded && n > 1 { " (без Distributed Training веса не шардируются)" } else { "" }));
    }

    // Model FLOPs Utilisation (real-world vs theoretical peak).
    let mut mfu = if dev.kind == data::DevKind::Cpu { 0.5 } else { 0.25 };
    if dev.kind != data::DevKind::Cpu && r("gpgpu") { mfu += 0.05; }
    if c.arch == "transformer" || c.arch == "moe" || c.arch == "dit" { mfu += 0.05; }
    mfu += ctx.infra_bonus;
    if c.grad_ckpt { mfu *= 0.75; }
    if c.moe { mfu *= 0.85; }
    if n > 1 {
        if !r("dist") && n > 8 { mfu *= 0.4; p.warnings.push("Более 8 устройств без Distributed Training: сильный штраф к эффективности".into()); }
        else { mfu *= (1.0 - 0.012 * (n as f64).log2()).max(0.7); }
    }
    if micro_tokens < 512.0 { mfu *= 0.6; p.warnings.push("Слишком маленький micro-batch: низкая утилизация".into()); }
    p.mfu = mfu.clamp(0.02, 0.65);
    p.throughput_flops = peak * 1e12 * n as f64 * p.mfu;
    p.tokens_per_sec = if pa > 0.0 { p.throughput_flops / (6.0 * pa) } else { 0.0 };
    p.days = if p.throughput_flops > 0.0 { flops / p.throughput_flops / 86400.0 } else { f64::INFINITY };
    if p.days > 3650.0 { p.errors.push(format!("Обучение займёт {:.0} лет — нереалистично", p.days / 365.0)); }

    p.power_kw = dev.power_w() * n as f64 / 1000.0;
    p.energy_mwh = p.power_kw * ctx.pue * p.days.min(1e6) * 24.0 / 1000.0;
    p.energy_cost = p.energy_mwh * 1000.0 * ctx.power_price;
    p.total_cost = p.energy_cost + p.rent_cost;

    // Inference speed (memory-bandwidth bound decode, single stream).
    let mut tps = dev.bw_gbs * 1e9 * 0.6 / (pa * infer_bytes).max(1.0);
    if r("inference") { tps *= 2.0; }
    if p.weights_gb > dev.mem_gb * n as f64 { tps *= 0.05; p.warnings.push("Веса не помещаются в память устройств для инференса".into()); }
    p.inference_tps = tps;
    p.latency_ms = if tps > 0.0 { 1000.0 / tps } else { f64::INFINITY };
    if tps < c.target_tps { p.warnings.push(format!("Скорость генерации {:.1} tokens/s ниже цели {:.0}", tps, c.target_tps)); }

    finish_loss(p, c, ctx)
}

fn finish_loss(mut p: Plan, c: &ModelCfg, ctx: &Ctx) -> Plan {
    let ev = evaluate(c, ctx.researched, 0.0, 0.0);
    p.est_loss = ev.loss;
    p
}

fn research_name(id: &str) -> &'static str { data::research(id).map(|r| r.name).unwrap_or("?") }

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Eval {
    pub loss: f64,
    pub skills: Vec<(String, f64)>,
    /// (benchmark id, score in benchmark units, normalized 0..1)
    pub benches: Vec<(String, f64, f64)>,
    pub quality: f64,
}

/// Chinchilla parametric loss: L(N, D) = E + A/N^α + B/D^β.
pub fn chinchilla(n: f64, d: f64) -> f64 {
    1.69 + 406.4 / n.max(1e3).powf(0.34) + 410.7 / d.max(1e3).powf(0.28)
}

fn sigmoid(x: f64) -> f64 { 1.0 / (1.0 + (-x).exp()) }

/// Evaluate a trained model. `data_quality` (0..1) is the weighted dataset quality, `bonus` general loss reduction.
pub fn evaluate(c: &ModelCfg, r: &dyn Fn(&str) -> bool, data_quality: f64, bonus: f64) -> Eval {
    let (_, pa) = param_counts(c);
    let arch_eff = data::arch(&c.arch).map(|a| a.eff).unwrap_or(0.5);
    let moe_gain = if c.moe { 1.0 + 0.25 * (c.experts.max(1) as f64 / c.active_experts.max(1) as f64).ln() } else { 1.0 };
    let mut eff_research = 1.0;
    if r("nn") { eff_research *= 1.05; }
    if r("dl") { eff_research *= 1.1; }
    let n_eff = pa * arch_eff * moe_gain * eff_research;

    let d = data_tokens(c);
    let unique = d / c.epochs.max(0.01);
    // Repetition: epoch k contributes 0.85^k (diminishing returns, Muennighoff et al. 2023 style).
    let full = c.epochs.floor().max(0.0) as i32;
    let mut eff_ep = 0.0;
    for k in 0..full { eff_ep += 0.85f64.powi(k); }
    eff_ep += (c.epochs - full as f64).max(0.0) * 0.85f64.powi(full);
    let mut q = if data_quality > 0.0 { data_quality } else { 0.55 };
    q += c.data_filtering.clamp(0.0, 1.0) * if r("dataeng") { 0.35 } else { 0.2 };
    if c.dedup { q += 0.05; }
    let s = c.synthetic_share.clamp(0.0, 0.95);
    q += if r("synth") { 0.15 * s } else { -0.8 * s * s };
    let q = q.clamp(0.1, 1.2);
    let d_eff = unique * eff_ep * (0.3 + 0.7 * q);

    let mut l = chinchilla(n_eff, d_eff) - bonus;
    // Hyper-parameter penalties.
    let opt_lr = (0.003 * (n_eff / 1e8).powf(-0.25)).clamp(1e-5, 1e-2);
    let lr_ratio = (c.lr.max(1e-9) / opt_lr).ln();
    l += (0.03 * lr_ratio * lr_ratio).min(1.5);
    if c.lr > opt_lr * 10.0 { l += 2.0; }
    let opt_b = (0.5 * (n_eff / 1e9).powf(0.3)).clamp(0.001, 64.0);
    let br = (c.batch_tokens_m.max(1e-6) / opt_b).ln();
    l += 0.01 * br * br;
    if c.warmup_pct < 0.1 { l += 0.02; }
    l += 0.05 * (c.weight_decay - 0.1).abs();
    if d_eff / n_eff.max(1.0) > 20.0 { l += 0.2 * c.dropout; } else { l -= 0.03 * c.dropout.min(0.2); }
    l += match c.optimizer.as_str() { "adamw" => 0.0, "adam" => 0.01, "lion" => -0.005, "adafactor" => 0.01, "sgd" => 0.08, _ => 0.05 };
    l += match c.precision.as_str() { "fp8" if !r("fp8") => 0.05, "fp16" => 0.005, _ => 0.0 };
    if c.grad_clip <= 0.0 { l += 0.03; }
    if c.schedule == "constant" { l += 0.02; }
    l += match c.tokenizer.as_str() { "bpe" | "sentencepiece" | "tiktoken" => 0.0, "word" => 0.06, "char" => 0.1, _ => 0.03 };
    if is_text_type(&c.mtype) {
        let vr = (c.vocab.max(100) as f64 / 50000.0).ln();
        l += 0.01 * vr * vr;
        let ar = ((c.hidden as f64 / c.layers.max(1) as f64) / 100.0).ln();
        l += 0.01 * ar * ar;
    }
    l += match c.quant.as_str() { "int8" => 0.005, "int4" => 0.03, _ => 0.0 };

    // Skill-specific modifiers.
    let sk = |name: &str, extra: f64| (name.to_string(), l + extra);
    let ctx_pen = if c.context < 2048 { 0.05 } else { 0.0 } + if c.context < 512 { 0.1 } else { 0.0 };
    let mut reason = ctx_pen;
    let mut code = ctx_pen;
    let mut know = 0.0;
    let mut agent = 0.3;
    if c.finetune != "none" { know -= 0.01; reason -= 0.02; code -= 0.02; }
    match c.rl.as_str() { "rlhf" | "rlaif" => { reason -= 0.02; code -= 0.01; } "reasoning" => { reason -= 0.08; code -= 0.05; agent -= 0.05; } _ => {} }
    if c.pref_opt != "none" { know -= 0.005; reason -= 0.01; }
    reason += 0.01 * c.alignment;
    if r("agents") { agent -= 0.25; }
    match c.specialization.as_str() {
        "code" => { code -= 0.05; know += 0.02; agent -= 0.03; }
        "math" => { reason -= 0.04; know += 0.01; }
        "science" => { reason -= 0.02; know -= 0.01; }
        "chat" => { know -= 0.01; }
        _ => {}
    }
    if c.mtype == "code" { code -= 0.04; }
    let code_share = c.data_types.iter().filter(|t| *t == "code").count() as f64 * 0.03;
    code -= code_share;
    let vision = if c.multimodality > 0 || matches!(c.mtype.as_str(), "vision" | "image" | "video" | "multimodal") { 0.0 } else { 5.0 };
    let skills = vec![sk("know", know), sk("reason", reason), sk("code", code), sk("agent", agent), sk("vision", vision), sk("audio", 0.0)];

    // Benchmarks (calibration per modality family).
    let mut benches = vec![];
    for b in data::BENCHMARKS {
        if !b.types.contains(&c.mtype.as_str()) { continue; }
        let ls = skills.iter().find(|s| s.0 == b.skill).map(|s| s.1).unwrap_or(l);
        let (mid, k) = match c.mtype.as_str() {
            "vision" => (4.12 - 1.5 * (b.difficulty - 0.35), 1.77),
            "speech" | "audio" => (4.98, 1.43),
            "image" | "video" => (4.54, 1.57),
            "multimodal" if b.skill == "vision" => (1.95 - 0.6 * (b.difficulty - 0.45), 17.1),
            _ => (1.946 - 0.6 * (b.difficulty - 0.45), 17.1),
        };
        let frac = sigmoid((mid - ls) * k);
        let score = if b.lower_better { b.floor - (b.floor - b.ceil) * frac } else { b.floor + (b.ceil - b.floor) * frac };
        benches.push((b.id.to_string(), (score * 10.0).round() / 10.0, frac));
    }
    let quality = if benches.is_empty() { 0.0 } else { benches.iter().map(|b| b.2).sum::<f64>() / benches.len() as f64 };
    Eval { loss: l, skills, benches, quality }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn gpt3_like_mmlu_in_range() {
        let c = ModelCfg { mtype: "llm".into(), arch: "transformer".into(), layers: 96, hidden: 12288, heads: 96, kv_heads: 96,
            vocab: 50257, tokenizer: "bpe".into(), context: 2048, train_tokens_b: 300.0, epochs: 1.0, batch_tokens_m: 3.2,
            lr: 0.0006, optimizer: "adamw".into(), weight_decay: 0.1, dropout: 0.0, precision: "fp16".into(), ..Default::default() };
        let (pt, _) = param_counts(&c);
        assert!((pt / 1e9 - 175.0).abs() < 5.0, "params {}", pt / 1e9);
        let all = |_: &str| true;
        let e = evaluate(&c, &all, 0.6, 0.0);
        let mmlu = e.benches.iter().find(|b| b.0 == "mmlu").unwrap().1;
        assert!(mmlu > 30.0 && mmlu < 70.0, "mmlu {mmlu} loss {}", e.loss);
    }
}
