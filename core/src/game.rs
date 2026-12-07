//! Game state, daily simulation tick and player commands.

use crate::calendar::{self, civil_from_days, days_from_civil, interp, year_frac};
use crate::data::{self, COMPANIES, DEVICES, PREMISES};
use crate::model::{self, Eval, ModelCfg, Plan};
use crate::techs::{self, Bonuses};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::collections::BTreeMap;

pub const SAVE_VERSION: u32 = 1;

// ------------------------------------------------------------------ RNG
#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Rng(pub u64);
impl Rng {
    pub fn next(&mut self) -> u64 { let mut x = self.0; x ^= x << 13; x ^= x >> 7; x ^= x << 17; self.0 = x; x }
    pub fn f(&mut self) -> f64 { (self.next() >> 11) as f64 / (1u64 << 53) as f64 }
    pub fn range(&mut self, a: f64, b: f64) -> f64 { a + (b - a) * self.f() }
    pub fn pick<'a, T>(&mut self, v: &'a [T]) -> &'a T { &v[(self.next() % v.len() as u64) as usize] }
    pub fn chance(&mut self, p: f64) -> bool { self.f() < p }
}

// ------------------------------------------------------------------ Config
#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(default)]
pub struct Config {
    pub company: String,
    pub founder: String,
    pub logo_color: u32,
    pub logo_glyph: String,
    pub country: String,
    pub start_year: i32,
    pub capital: f64,
    /// 0 easy .. 3 very hard
    pub difficulty: u32,
    /// boom | normal | recession
    pub economy: String,
    /// none | grant | angel | talent | loan | cheap_power | no_rent_garage_bad_credit
    pub bonus: String,
    pub seed: u64,
}
impl Default for Config {
    fn default() -> Self {
        Self { company: "Garage AI".into(), founder: "Основатель".into(), logo_color: 0xFF4F8CFF, logo_glyph: "AI".into(),
            country: "US".into(), start_year: 1990, capital: 10_000.0, difficulty: 1, economy: "normal".into(), bonus: "none".into(), seed: 42 }
    }
}

// ------------------------------------------------------------------ State structs
#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Costs {
    pub salaries: f64, pub rent: f64, pub power: f64, pub cloud: f64, pub research: f64, pub data: f64,
    pub interest: f64, pub tax: f64, pub capex: f64, pub maintenance: f64, pub inference: f64, pub other: f64,
}
impl Costs {
    pub fn opex(&self) -> f64 { self.salaries + self.rent + self.power + self.cloud + self.research + self.data + self.interest + self.maintenance + self.inference + self.other }
    pub fn total(&self) -> f64 { self.opex() + self.tax + self.capex }
    fn add(&mut self, o: &Costs) {
        self.salaries += o.salaries; self.rent += o.rent; self.power += o.power; self.cloud += o.cloud; self.research += o.research;
        self.data += o.data; self.interest += o.interest; self.tax += o.tax; self.capex += o.capex; self.maintenance += o.maintenance;
        self.inference += o.inference; self.other += o.other;
    }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
#[serde(default)]
pub struct Revenue { pub api: f64, pub subs: f64, pub enterprise: f64, pub licensing: f64, pub contracts: f64, pub other: f64, pub investment: f64, pub job: f64 }
impl Revenue {
    pub fn operating(&self) -> f64 { self.api + self.subs + self.enterprise + self.licensing + self.contracts + self.other + self.job }
    fn add(&mut self, o: &Revenue) { self.api += o.api; self.subs += o.subs; self.enterprise += o.enterprise; self.licensing += o.licensing; self.contracts += o.contracts; self.other += o.other; self.investment += o.investment; self.job += o.job; }
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Period { pub start: i64, pub label: String, pub rev: Revenue, pub cost: Costs, pub cash_end: f64, pub valuation: f64 }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Employee {
    pub id: u32, pub name: String, pub role: String, pub salary: f64, pub skill: f64, pub exp: f64,
    pub motivation: f64, pub head: bool, pub hired_day: i64,
}
impl Employee { pub fn productivity(&self) -> f64 { (self.skill / 100.0) * (0.5 + self.motivation / 200.0) * (1.0 + (self.exp / 20.0).min(0.5)) } }

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Contract { pub id: u32, pub title: String, pub client: String, pub reward: f64, pub work: f64, pub progress: f64, pub deadline: i64, pub req: String }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct ActiveResearch { pub id: String, pub progress: f64, pub days_total: f64 }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct DataJob { pub kind: String, pub amount: f64, pub days_left: f64, pub cost_day: f64 }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct DataCenter {
    pub name: String, pub mw: f64, pub liquid: bool, pub pue: f64, pub racks: u32, pub server_slots: u32,
    pub build_cost: f64, pub days_left: f64, pub reliability: f64, pub latency_ms: f64, pub network_tbps: f64, pub area_m2: f64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Api {
    pub enabled: bool,
    pub price_in: f64,
    pub price_out: f64,
    /// For non-text models: price per image / video-second / audio-minute / 1k calls.
    pub price_unit: f64,
    pub sub_enabled: bool,
    pub sub_price: f64,
    pub enterprise: bool,
    pub free_tier: bool,
    pub rpm: f64,
    pub tpm: f64,
    pub keys: Vec<String>,
    // stats
    pub share: f64,
    pub customers: f64,
    pub subscribers: f64,
    pub units_day: f64,
    pub revenue_day: f64,
    pub inference_cost_day: f64,
    pub revenue_total: f64,
}

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct OpenWeights { pub published: bool, pub hf: bool, pub license: String, pub card: String, pub version: u32,
    pub downloads: f64, pub likes: f64, pub discussions: f64, pub dataset_published: bool }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Model {
    pub id: u32,
    pub cfg: ModelCfg,
    pub plan: Plan,
    /// training | done | cancelled
    pub status: String,
    pub progress: f64,
    pub started: i64,
    pub finished: i64,
    pub devices_used: u32,
    pub data_quality: f64,
    pub eval: Option<Eval>,
    pub bench_published: bool,
    pub bench_history: Vec<(i64, String, f64)>,
    pub api: Api,
    pub open: OpenWeights,
    pub legal_risk: bool,
    pub spent: f64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Competitor {
    pub id: String,
    pub active: bool,
    pub acquired_by_player: bool,
    pub valuation: f64,
    pub gpus: f64,
    pub staff: f64,
    pub quality: f64,
    pub price_factor: f64,
    pub open_weights: bool,
    pub listed: bool,
    pub exchange: String,
    pub last_release: i64,
    pub releases: u32,
    pub relation: f64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Loan { pub principal: f64, pub rate: f64, pub taken: i64, pub term_days: i64 }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Investor { pub name: String, pub kind: String, pub shares: f64 }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct RoundOffer { pub investor: String, pub amount: f64, pub pre_money: f64, pub expires: i64 }

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Stock {
    pub public: bool,
    pub exchange: String,
    pub ticker: String,
    pub shares: f64,
    pub founder_shares: f64,
    pub price: f64,
    pub sentiment: f64,
    pub dividend_per_share: f64,
    pub investors: Vec<Investor>,
    pub offers: Vec<RoundOffer>,
    pub history: Vec<(i64, f64)>,
    pub ipo_day: i64,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Effect { pub kind: String, pub mult: f64, pub days_left: f64 }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct News { pub day: i64, pub kind: String, pub title: String, pub text: String, pub real: bool }

#[derive(Serialize, Deserialize, Clone, Debug, Default)]
pub struct Perks { pub research_credits: u32, pub supply_discount_until: i64, pub cloud_discount_until: i64,
    pub gov_contract_until: i64, pub gov_contract_day: f64, pub bonus_loss: f64 }

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct Game {
    pub version: u32,
    pub cfg: Config,
    pub day: i64,
    pub start_day: i64,
    pub rng: Rng,
    pub cash: f64,
    pub loans: Vec<Loan>,
    pub premise: usize,
    pub premise_owned: bool,
    pub devices: BTreeMap<String, u32>,
    pub device_book: f64,
    pub rented: BTreeMap<String, u32>,
    pub servers: BTreeMap<String, u32>,
    pub datacenters: Vec<DataCenter>,
    pub staff: Vec<Employee>,
    pub candidates: Vec<Employee>,
    pub next_id: u32,
    pub research_done: Vec<String>,
    pub research_active: Vec<ActiveResearch>,
    pub datasets: Vec<String>,
    pub custom_text_b: f64,
    pub custom_images_m: f64,
    pub custom_audio_h: f64,
    pub data_jobs: Vec<DataJob>,
    pub models: Vec<Model>,
    pub competitors: Vec<Competitor>,
    pub stock: Stock,
    pub reputation: f64,
    pub effects: Vec<Effect>,
    pub news: Vec<News>,
    pub real_events_seen: Vec<String>,
    pub perks: Perks,
    pub today_rev: Revenue,
    pub today_cost: Costs,
    pub month: Period,
    pub months: Vec<Period>,
    pub days_hist: Vec<(i64, f64, f64, f64)>,
    pub month_profit_for_tax: f64,
    pub currency: String,
    pub valuation: f64,
    pub game_over: bool,
    #[serde(default)] pub job: String,
    #[serde(default)] pub job_mode: String,
    #[serde(default)] pub contracts: Vec<Contract>,
    #[serde(default)] pub contract_offers: Vec<Contract>,
    #[serde(default)] pub contracts_done: u32,
    #[serde(default)] pub last_post_money: f64,
    #[serde(default)] pub last_round_day: i64,
    #[serde(default)] pub rnd_spent: f64,
    #[serde(skip)] pub bon: Bonuses,
}

// ------------------------------------------------------------------ helpers
const FIRST: &[&str] = &["Alex", "Maria", "Ivan", "Wei", "Yuki", "Priya", "John", "Elena", "Omar", "Sofia", "Lukas", "Chen", "Aisha", "David",
    "Anna", "Kenji", "Lena", "Raj", "Olga", "Marco", "Sara", "Dmitri", "Mei", "Noah", "Fatima", "Pavel", "Hana", "Leo", "Ines", "Tariq"];
const LAST: &[&str] = &["Smith", "Ivanova", "Zhang", "Tanaka", "Patel", "Müller", "Rossi", "Kim", "Garcia", "Novak", "Petrov", "Lee", "Cohen",
    "Dubois", "Silva", "Nakamura", "Kowalski", "Haddad", "Larsen", "Singh", "Volkov", "Wang", "Moreau", "Brown", "Sato"];

pub const UNIVERSITIES: &[(&str, i32)] = &[("MIT", 1861), ("Stanford University", 1885), ("Carnegie Mellon University", 1900),
    ("University of Toronto", 1827), ("University of Oxford", 1096), ("ETH Zürich", 1855), ("Tsinghua University", 1911), ("МФТИ", 1951), ("UC Berkeley", 1868)];
pub const VCS: &[(&str, i32)] = &[("Sequoia Capital", 1972), ("Kleiner Perkins", 1972), ("Accel", 1983), ("Benchmark", 1995),
    ("Lightspeed Venture Partners", 2000), ("Andreessen Horowitz", 2009), ("SoftBank Vision Fund", 2017), ("Thrive Capital", 2009)];
pub const CLOUDS: &[(&str, i32)] = &[("Amazon Web Services", 2006), ("Google Cloud", 2008), ("Microsoft Azure", 2010), ("CoreWeave", 2017)];

/// Real historical milestones (date-accurate), shown as news when the game date passes them.
pub const REAL_EVENTS: &[(i32, u32, u32, &str, &str)] = &[
    (1997, 5, 11, "IBM Deep Blue обыграл Каспарова", "Шахматный компьютер IBM Deep Blue выиграл матч у чемпиона мира Гарри Каспарова."),
    (1997, 11, 15, "Опубликована статья LSTM", "Hochreiter и Schmidhuber опубликовали архитектуру Long Short-Term Memory."),
    (1999, 8, 31, "NVIDIA GeForce 256", "NVIDIA представила GeForce 256 — «первый GPU» по терминологии компании."),
    (2006, 8, 25, "Запуск Amazon EC2", "AWS открыла бета-доступ к облачным вычислениям EC2."),
    (2007, 2, 15, "Вышла CUDA", "NVIDIA выпустила CUDA — GPU становятся пригодны для общих вычислений."),
    (2009, 6, 20, "ImageNet", "Представлен датасет ImageNet (CVPR 2009)."),
    (2012, 9, 30, "AlexNet выиграл ImageNet", "AlexNet (Krizhevsky, Sutskever, Hinton) резко снизил ошибку на ILSVRC 2012."),
    (2014, 1, 26, "Google покупает DeepMind", "Google приобрела британскую лабораторию DeepMind."),
    (2014, 6, 10, "Представлены GAN", "Ian Goodfellow и соавторы опубликовали генеративно-состязательные сети."),
    (2015, 12, 11, "Основана OpenAI", "Объявлено о создании некоммерческой организации OpenAI."),
    (2016, 3, 15, "AlphaGo обыграл Ли Седоля", "AlphaGo от DeepMind выиграл матч 4:1."),
    (2017, 6, 12, "«Attention Is All You Need»", "Опубликована архитектура Transformer."),
    (2018, 10, 11, "Google представил BERT", "BERT устанавливает новые рекорды в NLP."),
    (2020, 5, 28, "Опубликована GPT-3", "OpenAI опубликовала статью о GPT-3 (175B параметров)."),
    (2020, 5, 14, "NVIDIA A100", "NVIDIA представила ускоритель A100 на архитектуре Ampere."),
    (2020, 11, 30, "AlphaFold 2", "AlphaFold 2 показал прорыв в предсказании структуры белков (CASP14)."),
    (2021, 1, 28, "Основана Anthropic", "Создана компания Anthropic (дата регистрации — 2021)."),
    (2022, 3, 22, "Анонс NVIDIA H100", "NVIDIA анонсировала H100 на архитектуре Hopper."),
    (2022, 8, 22, "Stable Diffusion", "Stability AI выпустила открытые веса Stable Diffusion."),
    (2022, 11, 30, "Запуск ChatGPT", "OpenAI запустила ChatGPT — начало бума генеративного ИИ."),
    (2023, 2, 24, "Meta LLaMA", "Meta AI представила семейство моделей LLaMA."),
    (2023, 3, 14, "GPT-4 и Claude", "OpenAI выпустила GPT-4; Anthropic открыла доступ к Claude."),
    (2023, 12, 6, "Google Gemini", "Google DeepMind представила Gemini."),
    (2024, 3, 4, "Claude 3", "Anthropic выпустила семейство Claude 3."),
    (2024, 3, 18, "NVIDIA Blackwell", "NVIDIA анонсировала архитектуру Blackwell (B200, GB200)."),
    (2024, 5, 13, "GPT-4o", "OpenAI представила мультимодальную GPT-4o."),
    (2024, 9, 12, "OpenAI o1", "OpenAI представила reasoning-модель o1."),
    (2025, 1, 20, "DeepSeek-R1", "DeepSeek выпустила открытую reasoning-модель R1."),
    (2025, 3, 28, "IPO CoreWeave", "CoreWeave вышла на NASDAQ."),
];

fn salary_year_factor(year: f64, role: &str) -> f64 {
    let cpi = interp(&[(1990.0, 0.42), (2000.0, 0.55), (2010.0, 0.7), (2020.0, 0.84), (2024.0, 1.0)], year, 1.03);
    let ai = if matches!(role, "mle" | "rs" | "gpu") { interp(&[(1990.0, 0.6), (2012.0, 0.65), (2016.0, 0.85), (2023.0, 1.0)], year, 1.02) } else { 1.0 };
    cpi * ai
}

/// Annual market size per model type (USD, game estimate — not real market data).
fn market_size(t: &str, y: f64) -> f64 {
    let tb: &[(f64, f64)] = match t {
        "llm" => &[(1990.0, 5e7), (2000.0, 2e8), (2010.0, 6e8), (2018.0, 2e9), (2020.0, 3e9), (2022.0, 5e9), (2023.0, 1e10), (2024.0, 2e10), (2025.0, 4e10), (2026.0, 7e10)],
        "code" => &[(2000.0, 0.0), (2019.0, 1e7), (2021.0, 5e7), (2022.0, 2e8), (2023.0, 1e9), (2024.0, 3e9), (2025.0, 8e9), (2026.0, 1.5e10)],
        "multimodal" => &[(2019.0, 0.0), (2021.0, 1e7), (2023.0, 1e9), (2024.0, 5e9), (2026.0, 2e10)],
        "vision" => &[(1990.0, 3e7), (2000.0, 2e8), (2010.0, 1e9), (2015.0, 3e9), (2020.0, 1e10), (2026.0, 2.5e10)],
        "speech" => &[(1990.0, 2e7), (2000.0, 1.5e8), (2010.0, 6e8), (2020.0, 3e9), (2026.0, 8e9)],
        "image" => &[(2013.0, 0.0), (2018.0, 1e7), (2021.0, 5e7), (2022.0, 4e8), (2023.0, 1.5e9), (2026.0, 6e9)],
        "video" => &[(2022.0, 0.0), (2023.0, 5e7), (2024.0, 4e8), (2026.0, 3e9)],
        "audio" => &[(2019.0, 0.0), (2021.0, 2e7), (2023.0, 2e8), (2026.0, 1.5e9)],
        "embed" => &[(2000.0, 1e7), (2013.0, 5e7), (2020.0, 2e8), (2023.0, 8e8), (2026.0, 2e9)],
        "science" => &[(1995.0, 1e7), (2010.0, 1e8), (2020.0, 1e9), (2026.0, 5e9)],
        _ => &[(1990.0, 0.0)],
    };
    interp(tb, y, 1.25)
}

/// Reference unit price per model type and year (USD per 1M tokens / image / video-second / audio-minute / 1k calls).
pub fn ref_price(t: &str, y: f64) -> f64 {
    match t {
        "llm" | "code" | "multimodal" | "science" => interp(&[(1990.0, 500.0), (2010.0, 200.0), (2020.0, 60.0), (2023.0, 15.0), (2024.0, 6.0), (2025.0, 4.0), (2026.0, 3.0)], y, 0.8),
        "embed" => interp(&[(1990.0, 50.0), (2020.0, 0.4), (2023.0, 0.1), (2026.0, 0.05)], y, 0.85),
        "image" => interp(&[(2014.0, 1.0), (2022.0, 0.02), (2024.0, 0.04), (2026.0, 0.03)], y, 0.9),
        "video" => interp(&[(2022.0, 2.0), (2024.0, 0.5), (2026.0, 0.2)], y, 0.85),
        "audio" | "speech" => interp(&[(1990.0, 1.0), (2010.0, 0.1), (2020.0, 0.024), (2023.0, 0.006), (2026.0, 0.004)], y, 0.9),
        "vision" => interp(&[(1990.0, 50.0), (2010.0, 5.0), (2020.0, 1.5), (2026.0, 1.0)], y, 0.9),
        _ => 1.0,
    }
}

/// Token-equivalents of compute per billing unit (for inference cost).
fn tokens_per_unit(t: &str, cfg: &ModelCfg) -> f64 {
    match t {
        "llm" | "code" | "multimodal" | "science" | "embed" => 1e6,
        "image" => 256.0 * (cfg.resolution as f64 / 256.0).powi(2) * cfg.diffusion_steps.max(1) as f64 / 4.0 * cfg.imgs_per_req.max(1) as f64,
        "video" => 24.0 * 256.0 * cfg.diffusion_steps.max(1) as f64 / 8.0,
        "audio" | "speech" => 3000.0,
        "vision" => 256_000.0,
        _ => 1e6,
    }
}

/// Frontier quality (normalised 0..1 benchmark fraction) of the best public models of a type in a year — game curve.
fn frontier(t: &str, y: f64) -> f64 {
    let tb: &[(f64, f64)] = match t {
        "llm" | "code" | "science" | "embed" => &[(1990.0, 0.0), (2010.0, 0.01), (2018.0, 0.08), (2019.0, 0.15), (2020.0, 0.3), (2021.0, 0.42), (2022.0, 0.55), (2023.0, 0.8), (2024.0, 0.88), (2025.0, 0.93), (2026.0, 0.96), (2035.0, 0.995)],
        "multimodal" => &[(2020.0, 0.05), (2022.0, 0.3), (2023.0, 0.6), (2024.0, 0.78), (2026.0, 0.9), (2035.0, 0.99)],
        "vision" => &[(1990.0, 0.03), (2005.0, 0.2), (2010.0, 0.4), (2012.0, 0.69), (2015.0, 0.85), (2020.0, 0.95), (2026.0, 0.99)],
        "speech" | "audio" => &[(1990.0, 0.2), (2000.0, 0.5), (2010.0, 0.7), (2015.0, 0.9), (2022.0, 0.975), (2026.0, 0.985)],
        "image" => &[(2014.0, 0.1), (2018.0, 0.6), (2021.0, 0.8), (2022.0, 0.95), (2026.0, 0.98)],
        "video" => &[(2022.0, 0.1), (2024.0, 0.5), (2026.0, 0.85), (2030.0, 0.97)],
        _ => &[(1990.0, 0.0)],
    };
    interp(tb, y, 1.0).min(0.999)
}

pub fn base_rate(y: f64) -> f64 {
    interp(&[(1990.0, 0.08), (1995.0, 0.055), (2000.0, 0.065), (2003.0, 0.01), (2006.0, 0.05), (2008.5, 0.002), (2015.5, 0.0025), (2019.0, 0.024),
        (2020.2, 0.001), (2022.0, 0.002), (2023.5, 0.053), (2025.0, 0.043), (2026.0, 0.037)], y, 1.0)
}

fn fmt_money(v: f64) -> String {
    let a = v.abs();
    let (d, s) = if a >= 1e12 { (1e12, " трлн") } else if a >= 1e9 { (1e9, " млрд") } else if a >= 1e6 { (1e6, " млн") } else if a >= 1e3 { (1e3, " тыс.") } else { (1.0, "") };
    format!("${:.2}{}", v / d, s)
}

// ------------------------------------------------------------------ impl Game
impl Game {
    pub fn new(cfg: Config) -> Game {
        let start = days_from_civil(cfg.start_year.clamp(1990, 2026), 1, 1);
        let mut g = Game {
            version: SAVE_VERSION, rng: Rng(cfg.seed.max(1) ^ 0x9E3779B97F4A7C15), day: start, start_day: start,
            cash: cfg.capital.max(0.0), loans: vec![], premise: 0, premise_owned: false,
            devices: BTreeMap::new(), device_book: 0.0, rented: BTreeMap::new(), servers: BTreeMap::new(), datacenters: vec![],
            staff: vec![], candidates: vec![], next_id: 1, research_done: vec![], research_active: vec![],
            datasets: vec![], custom_text_b: 0.0005, custom_images_m: 0.0, custom_audio_h: 0.0, data_jobs: vec![], models: vec![],
            competitors: vec![], stock: Stock::default(), reputation: 1.0, effects: vec![], news: vec![], real_events_seen: vec![],
            perks: Perks::default(), today_rev: Revenue::default(), today_cost: Costs::default(), month: Period::default(),
            months: vec![], days_hist: vec![], month_profit_for_tax: 0.0, currency: "USD".into(), valuation: 0.0, game_over: false,
            job: String::new(), job_mode: "full".into(), contracts: vec![], contract_offers: vec![], contracts_done: 0,
            last_post_money: 0.0, last_round_day: 0, rnd_spent: 0.0, bon: Bonuses::default(),
            cfg,
        };
        g.month.start = start;
        g.month.label = Self::month_label(start);
        // Historical research baseline: everything public before start year is "known science" but must still be researched
        // by the player; however techniques older than 5 years are given for free (public knowledge).
        let y = g.cfg.start_year;
        loop {
            let mut added = false;
            for r in data::RESEARCH {
                if g.researched(r.id) || r.never_free { continue; }
                if (r.year + 5 <= y || r.id == "ml") && r.req.iter().all(|q| g.researched(q)) { g.research_done.push(r.id.into()); added = true; }
            }
            if !added { break; }
        }
        g.refresh_bonus();
        // Public open datasets existing at start are available.
        for d in data::DATASETS { if d.year <= y && d.cost == 0.0 { g.datasets.push(d.id.into()); } }
        // Starting hardware: one workstation + best affordable device of the era (only if capital allows).
        g.servers.insert("ws".into(), 1);
        g.cash -= 600.0_f64.min(g.cash);
        let budget = g.cash * 0.3;
        if let Some(d) = DEVICES.iter().filter(|d| d.year <= y && !d.rent_only && d.ml_capable && d.price() <= budget && d.mem_gb <= 32.0)
            .max_by(|a, b| a.peak_at("fp32").0.partial_cmp(&b.peak_at("fp32").0).unwrap()) {
            g.cash -= d.price();
            g.device_book += d.price();
            g.devices.insert(d.id.into(), 1);
        }
        // Founder
        let founder = Employee { id: 0, name: g.cfg.founder.clone(), role: "mle".into(), salary: 0.0, skill: 60.0, exp: 3.0, motivation: 100.0, head: true, hired_day: start };
        g.staff.push(founder);
        // Bonus
        match g.cfg.bonus.as_str() {
            "grant" => { let v = 25_000.0 * salary_year_factor(y as f64, "x"); g.cash += v; g.log("finance", "Государственный грант", &format!("Получен грант {}", fmt_money(v)), false); }
            "angel" => { let v = (g.cfg.capital * 2.0).max(50_000.0); g.cash += v; g.stock.investors.push(Investor { name: "Бизнес-ангел".into(), kind: "angel".into(), shares: 1_000_000.0 }); }
            "talent" => { let mut e = g.gen_employee("rs"); e.skill = 90.0; e.salary *= 0.5; g.staff.push(e); }
            "loan" => { let v = (g.cfg.capital * 3.0).max(30_000.0); g.cash += v; g.loans.push(Loan { principal: v, rate: base_rate(y as f64) + 0.03, taken: start, term_days: 3650 }); }
            "cheap_power" => g.effects.push(Effect { kind: "power".into(), mult: 0.7, days_left: 3650.0 }),
            _ => {}
        }
        match g.cfg.economy.as_str() {
            "boom" => g.effects.push(Effect { kind: "market".into(), mult: 1.3, days_left: 730.0 }),
            "recession" => g.effects.push(Effect { kind: "market".into(), mult: 0.7, days_left: 730.0 }),
            _ => {}
        }
        g.stock.shares = 10_000_000.0;
        g.stock.founder_shares = 10_000_000.0 - g.stock.investors.iter().map(|i| i.shares).sum::<f64>();
        g.stock.shares = g.stock.founder_shares + g.stock.investors.iter().map(|i| i.shares).sum::<f64>();
        g.stock.ticker = g.cfg.company.chars().filter(|c| c.is_ascii_alphabetic()).take(4).collect::<String>().to_uppercase();
        if g.stock.ticker.is_empty() { g.stock.ticker = "AIGM".into(); }
        // Competitors
        for c in COMPANIES {
            g.competitors.push(Competitor { id: c.id.into(), active: c.founded <= y, acquired_by_player: false, valuation: 0.0,
                gpus: 0.0, staff: 0.0, quality: 0.0, price_factor: 1.0, open_weights: matches!(c.id, "meta" | "mistral" | "deepseek" | "stability" | "hf" | "alibaba"),
                listed: c.listed.map(|l| l.1 <= y).unwrap_or(false), exchange: c.listed.map(|l| l.0.to_string()).unwrap_or_default(),
                last_release: start - (g.rng.f() * 200.0) as i64, releases: 0, relation: 20.0 });
        }
        g.update_competitors_static();
        g.refresh_candidates();
        g.gen_contract_offers();
        g.log("company", "Компания основана", &format!("{} начинает работу в гараже. Капитал: {}", g.cfg.company, fmt_money(g.cash)), false);
        g.valuation = g.compute_valuation();
        g
    }

    fn month_label(day: i64) -> String { let (y, m, _) = civil_from_days(day); format!("{:02}.{}", m, y) }
    pub fn year(&self) -> i32 { civil_from_days(self.day).0 }
    pub fn yf(&self) -> f64 { year_frac(self.day) }
    pub fn researched(&self, id: &str) -> bool { self.research_done.iter().any(|r| r == id) }
    fn eff(&self, kind: &str) -> f64 { self.effects.iter().filter(|e| e.kind == kind).map(|e| e.mult).product() }
    pub fn premise_ref(&self) -> &'static data::Premise { &PREMISES[self.premise] }

    fn log(&mut self, kind: &str, title: &str, text: &str, real: bool) {
        self.news.push(News { day: self.day, kind: kind.into(), title: title.into(), text: text.into(), real });
        if self.news.len() > 400 { self.news.drain(0..100); }
    }

    // ---------------- tech bonuses, day job and contracts
    pub fn refresh_bonus(&mut self) { if self.bon.n != self.research_done.len() || self.bon.n == 0 { self.bon = Bonuses::compute(&self.research_done); } }
    pub fn founder_factor(&self) -> f64 { if self.job.is_empty() { 1.0 } else if self.job_mode == "part" { 0.6 } else { 0.25 } }
    pub fn job_salary(&self, id: &str, mode: &str) -> f64 {
        let Some(j) = techs::JOBS.iter().find(|j| j.0 == id) else { return 0.0 };
        let role = if matches!(id, "mleng" | "researcher") { "mle" } else { "x" };
        j.2 * salary_year_factor(self.yf(), role) * (1.0 + self.bon.job) * if mode == "part" { 0.5 } else { 1.0 }
    }
    fn take_job(&mut self, id: &str, mode: &str) -> Result<String, String> {
        let j = techs::JOBS.iter().find(|j| j.0 == id).ok_or("Нет такой вакансии")?;
        if j.4 > self.year() { return Err("Такой профессии ещё нет".into()); }
        if !j.3.is_empty() && !self.researched(j.3) { return Err(format!("Нужна квалификация: исследуйте «{}»", data::research(j.3).map(|r| r.name).unwrap_or(j.3))); }
        self.job = id.into();
        self.job_mode = if mode == "part" { "part".into() } else { "full".into() };
        Ok(format!("Вы устроились: {} ({}), {} в год", j.1, if self.job_mode == "part" { "полставки" } else { "полный день" }, fmt_money(self.job_salary(id, &self.job_mode))))
    }
    fn gen_contract_offers(&mut self) {
        let yr = self.year();
        let pool: Vec<&(&str, &str, f64, f64, i32)> = techs::CONTRACTS.iter().filter(|c| c.4 <= yr && (c.1.is_empty() || self.researched(c.1))).collect();
        self.contract_offers.clear();
        if pool.is_empty() { return; }
        const CLIENTS: &[&str] = &["местный банк", "сеть супермаркетов", "логистическая компания", "страховая компания", "телеком-оператор",
            "городская больница", "завод", "университет", "интернет-магазин", "госучреждение", "почтовая служба", "авиакомпания"];
        let y = self.yf();
        for _ in 0..3 {
            let t = **self.rng.pick(&pool);
            let id = self.next_id; self.next_id += 1;
            let client = self.rng.pick(CLIENTS).to_string();
            let reward = (t.2 * salary_year_factor(y, "x") * self.rng.range(0.8, 1.3) * (1.0 + self.bon.contract) / 100.0).round() * 100.0;
            let work = t.3 * self.rng.range(0.8, 1.2);
            self.contract_offers.push(Contract { id, title: t.0.into(), client, reward, work, progress: 0.0, deadline: (work * 3.0 + 30.0) as i64, req: t.1.into() });
        }
    }
    fn take_contract(&mut self, id: u32) -> Result<String, String> {
        if self.contracts.len() >= 3 { return Err("Не больше 3 контрактов одновременно".into()); }
        let i = self.contract_offers.iter().position(|c| c.id == id).ok_or("Предложение уже неактуально")?;
        let mut c = self.contract_offers.remove(i);
        c.deadline += self.day;
        let msg = format!("Контракт принят: {} — {}", c.title, fmt_money(c.reward));
        self.contracts.push(c);
        Ok(msg)
    }
    fn tick_work(&mut self) {
        if !self.job.is_empty() {
            let pay = self.job_salary(&self.job.clone(), &self.job_mode.clone()) / 365.0;
            self.today_rev.job += pay; self.cash += pay;
        }
        if self.contracts.is_empty() { return; }
        let power = self.staff_power(&["ml", "research", "data", "product"]) + 0.15;
        let n = self.contracts.len() as f64;
        let mut done = vec![]; let mut failed = vec![];
        for c in &mut self.contracts {
            c.progress += (power / n).min(3.0) / c.work.max(1.0);
            if c.progress >= 1.0 { done.push(c.clone()); } else if self.day > c.deadline { failed.push(c.clone()); }
        }
        self.contracts.retain(|c| c.progress < 1.0 && self.day <= c.deadline);
        for c in done {
            self.cash += c.reward; self.today_rev.contracts += c.reward; self.contracts_done += 1;
            self.reputation = (self.reputation + 0.5).min(100.0);
            self.log("finance", "Контракт выполнен", &format!("{} для клиента «{}»: +{}", c.title, c.client, fmt_money(c.reward)), false);
        }
        for c in failed {
            let pen = c.reward * 0.1;
            self.cash -= pen; self.today_cost.other += pen;
            self.reputation = (self.reputation - 1.0).max(0.0);
            self.log("finance", "Срыв контракта", &format!("{}: неустойка {}, репутация −1", c.title, fmt_money(pen)), false);
        }
    }

    // ---------------- capacities
    pub fn power_capacity_kw(&self) -> f64 { self.premise_ref().power_kw + self.datacenters.iter().filter(|d| d.days_left <= 0.0).map(|d| d.mw * 1000.0).sum::<f64>() }
    pub fn server_capacity(&self) -> u32 { self.premise_ref().max_servers + self.datacenters.iter().filter(|d| d.days_left <= 0.0).map(|d| d.server_slots).sum::<u32>() }
    pub fn device_slots(&self) -> u32 { self.servers.iter().map(|(id, n)| data::server(id).map(|s| s.slots).unwrap_or(0) * n).sum() }
    pub fn device_count(&self) -> u32 { self.devices.values().sum() }
    pub fn server_count(&self) -> u32 { self.servers.values().sum() }
    pub fn liquid_capacity(&self) -> bool { self.datacenters.iter().any(|d| d.liquid && d.days_left <= 0.0) || self.premise >= 6 }
    pub fn it_power_kw(&self) -> f64 {
        let d: f64 = self.devices.iter().map(|(id, n)| data::device(id).map(|d| d.power_w()).unwrap_or(0.0) * *n as f64).sum();
        let s: f64 = self.servers.iter().map(|(id, n)| data::server(id).map(|s| s.watts).unwrap_or(0.0) * *n as f64).sum();
        (d + s) / 1000.0
    }
    pub fn pue(&self) -> f64 {
        let dcs: Vec<&DataCenter> = self.datacenters.iter().filter(|d| d.days_left <= 0.0).collect();
        let p = if dcs.is_empty() { self.premise_ref().pue } else { dcs.iter().map(|d| d.pue).sum::<f64>() / dcs.len() as f64 };
        (p - self.bon.pue).max(1.05)
    }
    pub fn power_price(&self) -> f64 {
        let base = data::country(&self.cfg.country).power_kwh;
        let infl = interp(&[(1990.0, 0.6), (2000.0, 0.7), (2010.0, 0.85), (2020.0, 0.95), (2024.0, 1.0)], self.yf(), 1.02);
        let dc = if self.datacenters.iter().any(|d| d.days_left <= 0.0) { 0.8 } else { 1.0 };
        base * infl * dc * self.eff("power") * (1.0 - self.bon.power)
    }
    pub fn used_devices(&self, id: &str) -> u32 {
        self.models.iter().filter(|m| m.status == "training" && m.cfg.device == id).map(|m| m.devices_used).sum()
    }
    pub fn free_devices(&self, id: &str) -> u32 {
        (self.devices.get(id).copied().unwrap_or(0) + self.rented.get(id).copied().unwrap_or(0)).saturating_sub(self.used_devices(id))
    }
    pub fn total_devices(&self) -> u32 { self.device_count() + self.rented.values().sum::<u32>() }

    fn staff_power(&self, skills: &[&str]) -> f64 {
        let mut s = 0.0;
        for e in &self.staff {
            let f = if e.id == 0 { self.founder_factor() } else { 1.0 };
            if let Some(r) = data::role(&e.role) { if skills.contains(&r.skill) { s += e.productivity() * f * if e.head { 1.15 } else { 1.0 }; } }
        }
        s * self.mgmt_factor()
    }
    fn count_skill(&self, skill: &str) -> usize { self.staff.iter().filter(|e| data::role(&e.role).map(|r| r.skill == skill).unwrap_or(false)).count() }
    pub fn mgmt_factor(&self) -> f64 {
        let n = self.staff.len() as f64;
        if n <= 8.0 { return 1.0; }
        let mgrs = self.count_skill("mgmt") as f64 + 1.0;
        (mgrs * 10.0 / n).clamp(0.6, 1.0)
    }
    pub fn infra_bonus(&self) -> f64 {
        let infra = self.staff_power(&["infra"]);
        let need = (self.total_devices() as f64 / 64.0).max(1.0);
        (0.1 * infra / need).min(0.1)
    }

    // ---------------- hiring
    fn gen_employee(&mut self, role: &str) -> Employee {
        let id = self.next_id; self.next_id += 1;
        let name = format!("{} {}", self.rng.pick(FIRST), self.rng.pick(LAST));
        let skill = (self.rng.range(35.0, 95.0) + self.bon.hire).min(99.0).round();
        let exp = (self.rng.f().powi(2) * 20.0).round();
        let base = data::role(role).map(|r| r.base_salary_2024).unwrap_or(100000.0);
        let salary = (base * salary_year_factor(self.yf(), role) * (0.6 + skill / 100.0 * 0.7) * (1.0 + exp / 40.0) / 100.0).round() * 100.0;
        Employee { id, name, role: role.into(), salary, skill, exp, motivation: self.rng.range(70.0, 100.0).round(), head: false, hired_day: self.day }
    }
    fn refresh_candidates(&mut self) {
        self.candidates.clear();
        for _ in 0..10 { let r = self.rng.pick(data::ROLES).id; let e = self.gen_employee(r); self.candidates.push(e); }
    }

    // ---------------- valuation & market helpers
    pub fn annual_revenue(&self) -> f64 {
        let recent: Vec<&(i64, f64, f64, f64)> = self.days_hist.iter().rev().take(30).collect();
        if recent.is_empty() { 0.0 } else { recent.iter().map(|d| d.1).sum::<f64>() / recent.len() as f64 * 365.0 }
    }
    pub fn annual_profit(&self) -> f64 {
        let recent: Vec<&(i64, f64, f64, f64)> = self.days_hist.iter().rev().take(90).collect();
        if recent.is_empty() { 0.0 } else { recent.iter().map(|d| d.1 - d.2).sum::<f64>() / recent.len() as f64 * 365.0 }
    }
    pub fn debt(&self) -> f64 { self.loans.iter().map(|l| l.principal).sum() }
    /// Net asset value: cash + equipment + real estate − debt.
    pub fn book_value(&self) -> f64 {
        self.cash + self.device_book + if self.premise_owned { self.premise_ref().buy } else { 0.0 }
            + self.datacenters.iter().map(|d| d.build_cost * 0.7).sum::<f64>() - self.debt()
    }
    /// Revenue multiple typical for AI/software companies of the era (EV/Revenue, approximate).
    pub fn revenue_multiple(&self) -> f64 {
        interp(&[(1990.0, 1.5), (1995.0, 3.0), (1999.5, 12.0), (2002.0, 2.0), (2007.0, 4.0), (2009.0, 2.0), (2013.0, 5.0), (2020.0, 10.0),
            (2022.5, 6.0), (2023.5, 20.0), (2026.0, 25.0)], self.yf(), 1.0) * self.eff("valuation") * (1.0 + self.bon.valuation)
    }
    /// Company value as an investor would see it: max of net assets, a revenue/profit multiple and the
    /// last priced round (decaying ~25%/year without progress). No made-up "tech" or reputation terms.
    pub fn compute_valuation(&self) -> f64 {
        if self.stock.public && self.stock.price > 0.0 { return self.stock.price * self.stock.shares; }
        self.fundamental_value()
    }
    pub fn fundamental_value(&self) -> f64 {
        let book = self.book_value();
        let rev = self.annual_revenue_ops();
        let profit = self.annual_profit();
        let ops = if rev > 0.0 { rev * self.revenue_multiple() + profit.max(0.0) * 8.0 } else { 0.0 };
        let years = (self.day - self.last_round_day).max(0) as f64 / 365.0;
        let round = self.last_post_money * 0.75f64.powf(years);
        let assets_in_ops = self.device_book + self.datacenters.iter().map(|d| d.build_cost * 0.7).sum::<f64>();
        (book.max(0.0) + (ops - assets_in_ops).max(0.0)).max(round).max(book).max(0.0)
    }
    /// Revenue from the company's business (excluding the founder's salary at a day job).
    pub fn annual_revenue_ops(&self) -> f64 {
        let recent: Vec<&Period> = self.months.iter().rev().take(3).collect();
        let cur = self.month.rev.operating() - self.month.rev.job;
        let days_cur = (self.day - self.month.start + 1).max(1) as f64;
        let mut tot = cur; let mut days = days_cur;
        for p in recent { tot += p.rev.operating() - p.rev.job; days += 30.4; }
        (tot / days * 365.0).max(0.0)
    }
    /// What a VC would pay for the potential (team, models, IP) — used only for investment offers.
    fn vc_potential(&self) -> f64 {
        let y = self.yf();
        let team = self.staff_power(&["ml", "research"]) * 1.5e6 * salary_year_factor(y, "rs") * interp(&[(1990.0, 0.3), (2012.0, 0.6), (2020.0, 1.0), (2023.0, 3.0)], y, 1.0);
        let best = self.models.iter().filter(|m| m.status == "done").map(|m| {
            let q = m.eval.as_ref().map(|e| e.quality).unwrap_or(0.0);
            let fr = frontier(&m.cfg.mtype, y).max(0.01);
            (q / fr).min(1.2).powi(4) * market_size(&m.cfg.mtype, y) * 0.03
        }).fold(0.0, f64::max);
        (team + best) * self.eff("valuation") * (1.0 + self.bon.valuation)
    }

    // ---------------- competitors
    fn update_competitors_static(&mut self) {
        let y = self.yf();
        for c in &mut self.competitors { if let Some((v, _)) = data::real_valuation(&c.id, y) { c.valuation = v; } }
        let y = self.yf();
        let yr = self.year();
        for c in &mut self.competitors {
            let info = COMPANIES.iter().find(|x| x.id == c.id).unwrap();
            if !c.active && info.founded <= yr && !c.acquired_by_player { c.active = true; }
            if let Some((_, ly)) = info.listed { if ly <= yr { c.listed = true; } }
            let age = (y - info.founded as f64).max(0.0);
            let scale = 10f64.powf(8.0 + 3.5 * ((y - 1990.0) / 36.0).clamp(0.0, 1.2)) * info.size * (1.0 - (-age / 6.0).exp());
            if c.valuation == 0.0 { c.valuation = scale.max(1e6); }
            c.quality = if info.ai_lab { frontier("llm", y) * (0.75 + 0.25 * info.strength) } else { frontier("llm", y) * 0.4 * info.strength };
            c.staff = (scale / 2e6).clamp(5.0, 200000.0);
            c.gpus = if y < 2007.0 { 0.0 } else { (scale / 1e6 * ((y - 2007.0) / 19.0).clamp(0.0, 1.0)).clamp(0.0, 1e6) };
        }
    }

    fn tick_competitors(&mut self) {
        let y = self.yf();
        let yr = self.year();
        let growth = interp(&[(1990.0, 0.08), (2000.0, 0.1), (2001.0, -0.1), (2003.0, 0.1), (2008.5, -0.2), (2010.0, 0.1), (2020.0, 0.2), (2023.0, 0.6), (2026.0, 0.4)], y, 1.0);
        let crisis = self.eff("market");
        let mut news = vec![];
        let n = self.competitors.len();
        for i in 0..n {
            let (id, active) = (self.competitors[i].id.clone(), self.competitors[i].active);
            let info = COMPANIES.iter().find(|x| x.id == id).unwrap();
            if !active && info.founded <= yr && !self.competitors[i].acquired_by_player {
                self.competitors[i].active = true;
                if info.founded > self.cfg.start_year { news.push(("competitor", format!("Основана {}", info.name), format!("{} ({}) появилась на рынке. Основатели: {}", info.name, info.country, info.founders), true)); }
            }
            if !self.competitors[i].active { continue; }
            let noise = self.rng.range(-0.02, 0.02);
            let c = &mut self.competitors[i];
            match data::real_valuation(&id, y) {
                Some((v, _)) => c.valuation = v,
                None => { c.valuation *= 1.0 + (growth * crisis.min(1.2) / 365.0) + noise / 10.0; c.valuation = c.valuation.max(1e6); }
            }
            // Quality tracks frontier with lag, bumped on release.
            let target = if info.ai_lab { frontier("llm", y) * (0.75 + 0.25 * info.strength) } else { frontier("llm", y) * 0.4 * info.strength };
            c.quality += (target - c.quality) * 0.01;
            c.price_factor = 0.6 + 0.8 * info.strength * if c.open_weights { 0.6 } else { 1.0 };
            if info.ai_lab && y >= 2012.0 && self.day - c.last_release > (150.0 + 200.0 * (1.0 - info.strength)) as i64 && self.rng.chance(0.01) {
                c.last_release = self.day; c.releases += 1;
                c.quality = (c.quality + 0.02).min(frontier("llm", y) * 1.02);
                news.push(("competitor", format!("{}: новый релиз модели", info.name),
                    format!("{} выпустила новую модель (событие симуляции). Известные реальные модели компании: {}", info.name, info.models), false));
            }
            if y >= 2016.0 && data::real_valuation(&id, y).is_none() && self.rng.chance(0.002) {
                let raise = c.valuation * self.rng.range(0.05, 0.15);
                c.valuation += raise;
                news.push(("finance", format!("{} привлекла инвестиции", info.name), format!("Раунд {} (симуляция).", fmt_money(raise)), false));
            }
            if y >= 2010.0 && self.rng.chance(0.004) {
                let add = (c.gpus * 0.1).max(1000.0);
                c.gpus += add;
                news.push(("hardware", format!("{} расширяет вычисления", info.name), format!("+{:.0} ускорителей (симуляция)", add), false));
            }
            if !c.listed && yr >= 2024 && c.valuation > 1e11 && info.listed.is_none() && self.rng.chance(0.0003) {
                c.listed = true; c.exchange = "NASDAQ".into();
                news.push(("market", format!("IPO {}", info.name), "Компания вышла на биржу (событие симуляции, не реальный факт).".into(), false));
            }
        }
        for (k, t, x, r) in news { self.log(k, &t, &x, r); }
    }

    fn market_share_target(&self, m: &Model, q: f64, price_ratio: f64) -> f64 {
        let y = self.yf();
        let t = m.cfg.mtype.as_str();
        let rep = 0.3 + self.reputation / 100.0 * 1.5;
        let product = 1.0 + 0.05 * self.staff_power(&["product"]).min(10.0);
        let speed = (m.plan.inference_tps / m.cfg.target_tps.max(1.0)).clamp(0.3, 1.2);
        let mut open_pen = 1.0;
        if m.open.published && m.open.license != "proprietary" && m.open.license != "cc-by-nc" { open_pen = 0.8; }
        let free = if m.api.free_tier { 1.1 } else { 1.0 };
        let diff = [1.3, 1.0, 0.8, 0.6][self.cfg.difficulty.min(3) as usize];
        let mod_f = match m.cfg.moderation.as_str() { "strict" => 0.9, "minimal" => 1.05, "custom" => 1.0, _ => 1.0 } * if m.cfg.adult { 1.08 } else { 1.0 };
        let a_p = q.max(0.001).powi(8) * price_ratio.powf(-1.0) * rep * product * speed * open_pen * free * diff * mod_f * self.bon.mkt_for(t);
        // competitors
        let fr = frontier(t, y);
        let mut sum_c = 0.0;
        for c in self.competitors.iter().filter(|c| c.active) {
            let info = COMPANIES.iter().find(|x| x.id == c.id).unwrap();
            if !info.ai_lab { continue; }
            let qc = (fr * (0.75 + 0.25 * info.strength) * (c.quality / frontier("llm", y).max(0.01)).clamp(0.5, 1.1)).min(0.999);
            sum_c += qc.max(0.001).powi(8) / c.price_factor * (0.5 + info.size);
        }
        // the "rest of the market" (other vendors / in-house solutions)
        sum_c += (fr * 0.7).max(0.02).powi(8) * 3.0 + 1e-6;
        a_p / (a_p + sum_c)
    }

    fn tick_models(&mut self) {
        let y = self.yf();
        let pue = self.pue();
        let price_kwh = self.power_price();
        let market_mult = self.eff("market");
        // idle owned device inference capacity (flops/s)
        let mut idle_flops = 0.0;
        for (id, n) in self.devices.iter().chain(self.rented.iter()) {
            if let Some(d) = data::device(id) {
                let free = (*n).saturating_sub(self.used_devices(id)) as f64;
                let (p, _) = d.peak_at(if d.int8.is_some() && self.researched("quant") { "fp8" } else { "bf16" });
                idle_flops += free * p * 1e12 * 0.35;
            }
        }
        // reference cloud $ per flop for overflow
        let cloud_ok = y >= 2006.5;
        let ref_dev = DEVICES.iter().filter(|d| d.year as f64 <= y && d.rent() > 0.0 && d.kind != data::DevKind::Cpu)
            .max_by(|a, b| (a.peak_at("bf16").0 / a.rent()).partial_cmp(&(b.peak_at("bf16").0 / b.rent())).unwrap());
        let cloud_disc = if self.perks.cloud_discount_until > self.day { 0.75 } else { 1.0 };
        let usd_per_flop = ref_dev.map(|d| d.rent() * cloud_disc / 3600.0 / (d.peak_at("bf16").0.max(0.001) * 1e12 * 0.35)).unwrap_or(f64::INFINITY);
        let researched = |id: &str| self.research_done.iter().any(|r| r == id);
        let inf_mult = if researched("inference") { 0.5 } else { 1.0 } * (1.0 - self.bon.infcost);
        let hf_mult = 1.0 + self.bon.hf;
        let enterprise_cap = self.staff_power(&["sales", "legal"]) > 0.3;
        let backend = self.staff_power(&["product", "infra"]) > 0.2 || self.staff.len() <= 2;

        let mut rev = Revenue::default();
        let mut cost_inf = 0.0;
        let mut cost_power_inf = 0.0;
        let mut rep_gain = 0.0;
        let mut news = vec![];

        let n = self.models.len();
        // compute shares first (immutable borrow)
        let mut targets = vec![0.0; n];
        for i in 0..n {
            let m = &self.models[i];
            if m.status != "done" || !m.api.enabled { continue; }
            let q = m.eval.as_ref().map(|e| e.quality).unwrap_or(0.0);
            let rp = ref_price(&m.cfg.mtype, y);
            let price = if model::is_text_type(&m.cfg.mtype) && m.cfg.mtype != "embed" { m.api.price_in * 0.75 + m.api.price_out * 0.25 } else { m.api.price_unit };
            targets[i] = self.market_share_target(m, q, (price.max(rp * 0.01)) / rp);
        }
        for i in 0..n {
            let m = &mut self.models[i];
            if m.status == "training" { continue; }
            if m.status == "done" {
                // open weights community
                if m.open.published {
                    let q = m.eval.as_ref().map(|e| e.quality).unwrap_or(0.0);
                    let hub = if m.open.hf && y >= 2017.0 { 1.0 } else { 0.15 } * hf_mult;
                    let age = (self.day - m.finished).max(1) as f64;
                    let dl = 30.0 * (q * 10.0).powi(3) * hub * (self.reputation / 20.0 + 0.5) * interp(&[(1990.0, 0.01), (2010.0, 0.2), (2020.0, 1.0), (2026.0, 3.0)], y, 1.1) / (1.0 + age / 120.0);
                    m.open.downloads += dl;
                    m.open.likes += dl * 0.004;
                    m.open.discussions += dl * 0.0004;
                    rep_gain += (dl.max(1.0)).ln() * 0.002;
                }
                if !m.api.enabled || !backend { m.api.revenue_day = 0.0; m.api.inference_cost_day = 0.0; m.api.units_day = 0.0; continue; }
                let t = m.cfg.mtype.clone();
                m.api.share += (targets[i] - m.api.share) * 0.02;
                let mkt_day = market_size(&t, y) / 365.0 * market_mult;
                let rp = ref_price(&t, y);
                let text = model::is_text_type(&t) && t != "embed";
                let price = if text { m.api.price_in * 0.75 + m.api.price_out * 0.25 } else { m.api.price_unit };
                let mut revenue = mkt_day * m.api.share * (price / rp);
                let mut units = if price > 0.0 { revenue / price } else { mkt_day * m.api.share / rp };
                // rate limits
                let arpu = interp(&[(1990.0, 50000.0), (2015.0, 20000.0), (2023.0, 5000.0)], y, 1.0);
                m.api.customers = (revenue * 365.0 / arpu).max(if revenue > 0.0 { 1.0 } else { 0.0 });
                if text && m.api.tpm > 0.0 && m.api.customers > 0.0 {
                    let tpm_need = units * 1e6 / m.api.customers / 1440.0;
                    if tpm_need > m.api.tpm { let f = m.api.tpm / tpm_need; units *= f; revenue *= f; }
                }
                let mut ent = 0.0;
                if m.api.enterprise && enterprise_cap { ent = revenue * 0.3; }
                // subscriptions
                let mut subs_rev = 0.0;
                let mut sub_units = 0.0;
                if m.api.sub_enabled && matches!(t.as_str(), "llm" | "multimodal" | "image" | "code") && y >= 2020.0 {
                    let pool = interp(&[(2020.0, 0.0), (2022.0, 1e6), (2023.0, 1e7), (2024.0, 3e7), (2025.0, 6e7), (2026.0, 1e8)], y, 1.15) * market_mult;
                    let target_subs = pool * targets[i] * (20.0 / m.api.sub_price.max(1.0)).powf(1.5).min(3.0);
                    m.api.subscribers += (target_subs - m.api.subscribers) * 0.02;
                    subs_rev = m.api.subscribers * m.api.sub_price / 30.0;
                    sub_units = m.api.subscribers * 1.0 / 30.0; // ~1M tokens per subscriber per month
                }
                let free_units = if m.api.free_tier { units * 0.2 } else { 0.0 };
                let total_units = units + free_units + sub_units;
                // inference cost
                let flops = total_units * tokens_per_unit(&t, &m.cfg) * 2.0 * m.plan.params_active
                    * match m.cfg.quant.as_str() { "int8" => 0.6, "int4" => 0.4, _ => 1.0 } * inf_mult;
                let own = idle_flops * 86400.0;
                let use_own = flops.min(own);
                idle_flops = ((own - use_own) / 86400.0).max(0.0);
                let overflow = flops - use_own;
                let own_power = if own > 0.0 { use_own / own.max(1.0) } else { 0.0 };
                let _ = own_power;
                let mut c_inf = 0.0;
                let mut served = 1.0;
                if overflow > 0.0 {
                    if cloud_ok && usd_per_flop.is_finite() { c_inf += overflow * usd_per_flop; }
                    else { served = use_own / flops.max(1.0); }
                }
                revenue *= served; subs_rev *= served; ent *= served;
                m.api.units_day = total_units * served;
                m.api.revenue_day = revenue + subs_rev + ent;
                m.api.inference_cost_day = c_inf;
                m.api.revenue_total += m.api.revenue_day;
                rev.api += revenue; rev.subs += subs_rev; rev.enterprise += ent;
                cost_inf += c_inf;
                let _ = (pue, price_kwh);
                if m.cfg.adult && !data::country(&self.cfg.country).adult_ok && self.rng.chance(0.01) {
                    news.push(("legal".to_string(), "Штраф регулятора".to_string(), format!("Модель {} нарушает местное законодательство о контенте 18+", m.cfg.name)));
                    cost_power_inf += market_size(&t, y) * 0.0005;
                }
                if m.legal_risk && self.rng.chance(0.002) {
                    news.push(("legal".to_string(), "Иск о нарушении лицензии данных".to_string(), format!("Правообладатели подали иск из-за обучающих данных модели {}", m.cfg.name)));
                    cost_power_inf += m.api.revenue_total * 0.05 + 50_000.0;
                }
            }
        }
        let legal = self.staff_power(&["legal"]);
        let fines = cost_power_inf / (1.0 + legal) * (1.0 - self.bon.fine);
        self.today_cost.other += fines;
        self.cash -= fines;
        for (k, t, x) in news { self.log(&k, &t, &x, false); }
        self.reputation = (self.reputation + rep_gain).min(100.0);
        self.today_rev.add(&rev);
        self.cash += rev.operating();
        self.today_cost.inference += cost_inf;
        self.cash -= cost_inf;
    }

    fn tick_training(&mut self) {
        let y = self.yf();
        let researched: Vec<String> = self.research_done.clone();
        let r = |id: &str| researched.iter().any(|x| x == id);
        let infra = self.infra_bonus();
        let ml_power = self.staff_power(&["ml", "research"]).max(0.3);
        let mut done = vec![];
        let bonus = self.perks.bonus_loss + self.bon.loss;
        for i in 0..self.models.len() {
            let m = &mut self.models[i];
            if m.status != "training" { continue; }
            let base_mfu = m.plan.mfu.max(0.01);
            let adj = ((base_mfu + infra * 0.3) / base_mfu) * (0.8 + 0.2 * ml_power.min(2.0) / 2.0);
            let thr = m.plan.throughput_flops * adj;
            m.progress += thr * 86400.0 / m.plan.flops.max(1.0);
            if m.progress >= 1.0 {
                m.progress = 1.0;
                m.status = "done".into();
                m.finished = self.day;
                let ev = model::evaluate(&m.cfg, &r, m.data_quality, bonus);
                for (b, s, _) in &ev.benches { m.bench_history.push((self.day, b.clone(), *s)); }
                m.eval = Some(ev);
                m.api.price_in = ref_price(&m.cfg.mtype, y);
                m.api.price_out = ref_price(&m.cfg.mtype, y) * 3.0;
                m.api.price_unit = ref_price(&m.cfg.mtype, y);
                m.api.sub_price = 20.0;
                m.api.rpm = 500.0; m.api.tpm = 200_000.0;
                done.push(i);
            }
        }
        for i in done {
            let (name, q) = { let m = &self.models[i]; (m.cfg.name.clone(), m.eval.as_ref().map(|e| e.quality).unwrap_or(0.0)) };
            self.reputation = (self.reputation + q * 5.0).min(100.0);
            self.log("model", &format!("Обучение завершено: {}", name), &format!("Итоговый loss {:.3}, качество {:.1}% (симуляция)", self.models[i].eval.as_ref().unwrap().loss, q * 100.0), false);
        }
    }

    fn tick_research(&mut self) {
        let yr = self.year();
        let power = (self.staff_power(&["research", "ml"]) + 0.2) * (1.0 + self.bon.rspeed);
        let mut finished = vec![];
        let n_active = self.research_active.len().max(1) as f64;
        for a in &mut self.research_active {
            let need = data::research(&a.id).map(|r| r.staff).unwrap_or(1) as f64;
            let speed = (power / n_active / (need * 0.7)).clamp(0.05, 2.0);
            a.progress += speed / a.days_total;
            if a.progress >= 1.0 { finished.push(a.id.clone()); }
        }
        self.research_active.retain(|a| a.progress < 1.0);
        for id in finished {
            if let Some(r) = data::research(&id) {
                self.research_done.push(id.clone());
                let extra: f64 = r.fx.split(';').filter_map(|p| p.strip_prefix("rep:")).filter_map(|v| v.parse::<f64>().ok()).sum();
                self.reputation = (self.reputation + 0.5 + extra).min(100.0);
                let unlocks = techs::unlock_text(&id);
                let early = if r.year > yr { " — раньше реальной истории!" } else { "" };
                self.log("research", &format!("Исследование завершено: {}", r.name), &format!("{}{}{}", r.effect, if unlocks.is_empty() { String::new() } else { format!(". Открыто: {}", unlocks.join(", ")) }, early), false);
            }
        }
    }

    fn tick_data(&mut self) {
        let de = self.staff_power(&["data"]) + 0.2;
        let mut cost = 0.0;
        let mut done = vec![];
        for j in &mut self.data_jobs {
            j.days_left -= de.min(3.0);
            cost += j.cost_day;
            if j.days_left <= 0.0 { done.push(j.clone()); }
        }
        self.data_jobs.retain(|j| j.days_left > 0.0);
        self.today_cost.data += cost;
        self.cash -= cost;
        for j in done {
            match j.kind.as_str() {
                "collect_text" | "synth_text" => self.custom_text_b += j.amount,
                "collect_images" => self.custom_images_m += j.amount,
                "collect_audio" => self.custom_audio_h += j.amount,
                _ => {}
            }
            self.log("data", "Сбор данных завершён", &format!("{}: +{}", j.kind, j.amount), false);
        }
    }

    fn tick_datacenters(&mut self) {
        let mut done = vec![];
        for d in &mut self.datacenters {
            if d.days_left > 0.0 { d.days_left -= 1.0; if d.days_left <= 0.0 { done.push(d.name.clone()); } }
        }
        for n in done { self.log("infra", "Дата-центр введён в эксплуатацию", &n, false); }
        let maint: f64 = self.datacenters.iter().map(|d| d.build_cost * 0.02 / 365.0).sum();
        self.today_cost.maintenance += maint;
        self.cash -= maint;
    }

    fn tick_events(&mut self) {
        let (y, m, d) = civil_from_days(self.day);
        for (ey, em, ed, t, x) in REAL_EVENTS {
            if (*ey, *em, *ed) == (y, m, d) && self.day > self.start_day {
                let key = format!("{}-{}-{}", ey, em, ed);
                if !self.real_events_seen.contains(&key) { self.real_events_seen.push(key); self.log("history", t, x, true); }
            }
        }
        for e in &mut self.effects { e.days_left -= 1.0; }
        self.effects.retain(|e| e.days_left > 0.0);
        let yf = self.yf();
        // historical macro shocks (real periods)
        if (y, m, d) == (2000, 3, 10) { self.effects.push(Effect { kind: "valuation".into(), mult: 0.5, days_left: 700.0 }); self.log("market", "Крах доткомов", "Пик NASDAQ 10.03.2000 — начинается падение технологических акций.", true); }
        if (y, m, d) == (2008, 9, 15) { self.effects.push(Effect { kind: "market".into(), mult: 0.7, days_left: 450.0 }); self.log("market", "Банкротство Lehman Brothers", "Мировой финансовый кризис.", true); }
        if (y, m, d) == (2020, 3, 11) { self.effects.push(Effect { kind: "market".into(), mult: 0.85, days_left: 120.0 }); self.log("market", "Пандемия COVID-19", "ВОЗ объявила пандемию; рынки падают.", true); }
        if (y, m, d) == (2022, 11, 30) { self.effects.push(Effect { kind: "valuation".into(), mult: 1.6, days_left: 900.0 }); }
        if yf >= 2020.5 && yf < 2023.0 && (y, m, d) == (2021, 1, 1) { self.effects.push(Effect { kind: "hwprice".into(), mult: 1.5, days_left: 540.0 }); self.log("hardware", "Мировой дефицит чипов", "Цены на GPU выросли.", true); }
        // random events
        let p = 1.0 / 120.0;
        if self.rng.chance(p) {
            let k = self.rng.next() % 9;
            let legal = self.staff_power(&["legal"]);
            match k {
                0 if yf >= 2016.0 => { self.effects.push(Effect { kind: "hwprice".into(), mult: 1.4, days_left: 90.0 }); self.log("hardware", "Дефицит GPU", "Цены на ускорители выросли на 40% (симуляция)", false); }
                1 => { self.effects.push(Effect { kind: "power".into(), mult: 1.3, days_left: 120.0 }); self.log("infra", "Рост тарифов на электроэнергию", "+30% на 120 дней (симуляция)", false); }
                2 => { self.effects.push(Effect { kind: "market".into(), mult: 0.75, days_left: 180.0 }); self.effects.push(Effect { kind: "valuation".into(), mult: 0.8, days_left: 180.0 }); self.log("market", "Падение рынка", "Спрос и оценки снижаются (симуляция)", false); }
                3 => { self.effects.push(Effect { kind: "valuation".into(), mult: 1.3, days_left: 180.0 }); self.log("market", "Инвестиционный бум", "Инвесторы активно вкладываются в ИИ (симуляция)", false); }
                4 if yf >= 2018.0 => {
                    let fine = self.annual_revenue() * 0.01 / (1.0 + legal);
                    self.cash -= fine; self.today_cost.other += fine;
                    self.log("legal", "Новый закон об ИИ", &format!("Расходы на соответствие требованиям: {} (симуляция)", fmt_money(fine)), false);
                }
                5 if !self.models.is_empty() => {
                    let fine = (self.annual_revenue() * 0.02).max(1000.0) / (1.0 + legal);
                    self.cash -= fine; self.today_cost.other += fine; self.reputation = (self.reputation - 5.0).max(0.0);
                    self.log("incident", "Утечка данных", &format!("Штрафы и ущерб: {}. Репутация −5", fmt_money(fine)), false);
                }
                6 if !self.research_active.is_empty() => {
                    let i = (self.rng.next() % self.research_active.len() as u64) as usize;
                    self.research_active[i].progress = (self.research_active[i].progress + 0.3).min(0.99);
                    self.log("research", "Прорыв в исследованиях", "Одно из исследований ускорилось на 30%", false);
                }
                7 => { self.effects.push(Effect { kind: "market".into(), mult: 1.2, days_left: 120.0 }); self.log("market", "Рост спроса на ИИ", "+20% спроса (симуляция)", false); }
                _ => {}
            }
        }
    }

    fn tick_staff(&mut self) {
        let mut sal = 0.0;
        let crowd = self.staff.len() as f64 / self.premise_ref().max_staff.max(1) as f64;
        for e in &mut self.staff {
            sal += e.salary / 365.0;
            let drift = if crowd > 1.0 { -0.2 } else { 0.01 };
            e.motivation = (e.motivation + drift + if e.motivation > 85.0 { -0.02 } else { 0.0 }).clamp(10.0, 100.0);
            e.exp += 1.0 / 365.0;
        }
        // attrition
        if self.rng.chance(0.003) && self.staff.len() > 1 {
            let i = 1 + (self.rng.next() % (self.staff.len() as u64 - 1)) as usize;
            if self.staff[i].motivation < 50.0 { let e = self.staff.remove(i); self.log("staff", "Сотрудник уволился", &format!("{} ({}) ушёл из-за низкой мотивации", e.name, e.role), false); }
        }
        self.today_cost.salaries += sal;
        self.cash -= sal;
    }

    fn tick_infra_costs(&mut self) {
        let it_kw = self.it_power_kw();
        let office_kw = self.staff.len() as f64 * 0.3;
        let busy_share = {
            let total = self.total_devices().max(1) as f64;
            let busy: u32 = self.models.iter().filter(|m| m.status == "training").map(|m| m.devices_used).sum();
            let inf = self.models.iter().any(|m| m.api.enabled && m.status == "done");
            (busy as f64 / total + if inf { 0.4 } else { 0.0 }).min(1.0)
        };
        let effective_kw = it_kw * (0.15 + 0.85 * busy_share) * self.pue() + office_kw;
        let power_cost = effective_kw * 24.0 * self.power_price();
        let rent = if self.premise_owned { self.premise_ref().buy * 0.01 / 365.0 } else { self.premise_ref().rent_month * 12.0 / 365.0 };
        let cloud_disc = if self.perks.cloud_discount_until > self.day { 0.75 } else { 1.0 };
        let cloud: f64 = self.rented.iter().map(|(id, n)| data::device(id).map(|d| d.rent()).unwrap_or(0.0) * *n as f64 * 24.0 * cloud_disc).sum();
        self.today_cost.power += power_cost; self.today_cost.rent += rent; self.today_cost.cloud += cloud;
        self.cash -= power_cost + rent + cloud;
        // depreciation 3 years straight-line on book value
        self.device_book *= 1.0 - 1.0 / (3.0 * 365.0);
        // loans
        let mut interest = 0.0;
        let fin = 1.0 - 0.05 * self.staff_power(&["finance"]).min(2.0);
        for l in &self.loans { interest += l.principal * l.rate * fin / 365.0; }
        self.today_cost.interest += interest;
        self.cash -= interest;
        // government contract
        if self.perks.gov_contract_until > self.day { self.today_rev.contracts += self.perks.gov_contract_day; self.cash += self.perks.gov_contract_day; }
    }

    fn tick_stock(&mut self) {
        if self.stock.public {
            let fundamental = self.fundamental_value() / self.stock.shares.max(1.0);
            let shock = self.rng.range(-0.025, 0.025);
            self.stock.sentiment = (self.stock.sentiment * 0.98 + shock).clamp(-0.6, 0.6);
            let target = fundamental * (1.0 + self.stock.sentiment);
            self.stock.price += (target - self.stock.price) * 0.1;
            self.stock.price = self.stock.price.max(0.01);
            self.stock.history.push((self.day, self.stock.price));
            if self.stock.history.len() > 4000 { self.stock.history.drain(0..1000); }
        }
        self.stock.offers.retain(|o| o.expires > self.day);
        self.valuation = self.compute_valuation();
    }

    fn end_of_day(&mut self) {
        let rev = self.today_rev.operating();
        let cost = self.today_cost.opex();
        self.month.rev.add(&self.today_rev);
        self.month.cost.add(&self.today_cost);
        self.month_profit_for_tax += rev - cost;
        self.days_hist.push((self.day, rev, cost + self.today_cost.capex, self.cash));
        if self.days_hist.len() > 800 { self.days_hist.drain(0..200); }
        self.today_rev = Revenue::default();
        self.today_cost = Costs::default();
        if self.cash < -(self.valuation * 0.5).max(10000.0) && !self.game_over {
            self.game_over = true;
            self.log("company", "Банкротство", "Компания не может расплатиться по обязательствам. Возьмите кредит, привлеките инвестиции или продайте активы.", false);
        }
    }

    fn start_of_month(&mut self) {
        // taxes on last month's profit
        let tax_rate = data::country(&self.cfg.country).tax * (1.0 - 0.05 * self.staff_power(&["finance"]).min(2.0));
        if self.month_profit_for_tax > 0.0 {
            let t = self.month_profit_for_tax * tax_rate;
            self.cash -= t; self.month.cost.tax += t;
        }
        self.month_profit_for_tax = 0.0;
        self.month.cash_end = self.cash;
        self.month.valuation = self.valuation;
        let done = std::mem::take(&mut self.month);
        self.months.push(done);
        self.month.start = self.day;
        self.month.label = Self::month_label(self.day);
        self.refresh_candidates();
        self.gen_contract_offers();
        // VC offers
        let y = self.yf();
        if !self.stock.public && self.researched("biz_corpfin") && self.reputation > 3.0 && self.rng.chance(0.25) && self.vc_potential() > 50_000.0 {
            let yr = self.year();
            let vcs: Vec<&(&str, i32)> = VCS.iter().filter(|v| v.1 <= yr).collect();
            if !vcs.is_empty() {
                let v = self.rng.pick(&vcs).0;
                let pre = (self.fundamental_value() + self.vc_potential()) * self.rng.range(0.8, 1.3);
                let amount = pre * self.rng.range(0.1, 0.3);
                self.stock.offers.push(RoundOffer { investor: v.into(), amount, pre_money: pre, expires: self.day + 30 });
                self.log("finance", "Предложение инвестиций", &format!("{} предлагает {} при pre-money {}", v, fmt_money(amount), fmt_money(pre)), false);
            }
        }
        // dividends quarterly
        let (_, m, _) = civil_from_days(self.day);
        if self.stock.public && self.stock.dividend_per_share > 0.0 && (m - 1) % 3 == 0 {
            let pay = self.stock.dividend_per_share / 4.0 * (self.stock.shares - self.stock.founder_shares);
            self.cash -= pay; self.month.cost.other += pay;
        }
        // loan maturity
        let day = self.day;
        let mut repay = 0.0;
        self.loans.retain(|l| if day - l.taken >= l.term_days { repay += l.principal; false } else { true });
        if repay > 0.0 { self.cash -= repay; self.log("finance", "Погашение кредита", &fmt_money(repay), false); }
        let _ = y;
    }

    pub fn tick(&mut self, days: u32) {
        for _ in 0..days {
            if self.game_over { return; }
            self.day += 1;
            self.refresh_bonus();
            let (_, _, d) = civil_from_days(self.day);
            if d == 1 { self.start_of_month(); }
            self.tick_work();
            self.tick_events();
            self.tick_staff();
            self.tick_infra_costs();
            self.tick_research();
            self.tick_data();
            self.tick_datacenters();
            self.tick_training();
            self.tick_models();
            self.tick_competitors();
            self.tick_stock();
            self.end_of_day();
        }
    }

    // ------------------------------------------------------------------ commands
    pub fn command(&mut self, cmd: &Value) -> Value {
        let s = |k: &str| cmd.get(k).and_then(|v| v.as_str()).unwrap_or("").to_string();
        let f = |k: &str| cmd.get(k).and_then(|v| v.as_f64()).unwrap_or(0.0);
        let u = |k: &str| cmd.get(k).and_then(|v| v.as_u64()).unwrap_or(0) as u32;
        let b = |k: &str| cmd.get(k).and_then(|v| v.as_bool()).unwrap_or(false);
        let gate = |sec: &str| -> Option<String> { if self.bon.has_section(sec) { None } else { Some(format!("Сначала исследуйте вкладку «{}»", techs::section_name(sec))) } };
        let needed = match s("cmd").as_str() {
            "build_dc" => gate("datacenters"), "ipo" | "accept_round" => gate("exchange"), "buy_device" | "buy_server" | "rent_device" => gate("hardware"),
            "move_premise" => gate("premises"), "deal" => gate("contacts"), "start_model" => gate("models"), "buy_dataset" | "data_job" => gate("datasets"),
            "set_api" | "publish_weights" => gate("api"), _ => None };
        if let Some(e) = needed { return json!({"ok": false, "msg": e}); }
        let res: Result<String, String> = match s("cmd").as_str() {
            "buy_device" => self.buy_device(&s("id"), u("qty").max(1)),
            "sell_device" => self.sell_device(&s("id"), u("qty").max(1)),
            "rent_device" => self.rent_device(&s("id"), u("qty").max(1)),
            "stop_rent" => { let id = s("id"); let q = u("qty").max(1); let have = self.rented.get(&id).copied().unwrap_or(0);
                let free = self.free_devices(&id); let q = q.min(have).min(free);
                if q == 0 { Err("Нечего освобождать (устройства заняты обучением?)".into()) } else { *self.rented.get_mut(&id).unwrap() -= q; Ok(format!("Аренда остановлена: {}", q)) } }
            "buy_server" => self.buy_server(&s("id"), u("qty").max(1)),
            "move_premise" => self.move_premise(&s("id"), b("buy")),
            "build_dc" => self.build_dc(&s("name"), f("mw"), b("liquid")),
            "hire" => self.hire(u("id")),
            "fire" => { let id = u("id"); if id == 0 { Err("Нельзя уволить основателя".into()) } else { let n = self.staff.len(); self.staff.retain(|e| e.id != id); if self.staff.len() < n { Ok("Сотрудник уволен".into()) } else { Err("Не найден".into()) } } }
            "raise" => { let id = u("id"); let pct = f("pct").clamp(0.0, 1.0); match self.staff.iter_mut().find(|e| e.id == id) { Some(e) => { e.salary *= 1.0 + pct; e.motivation = (e.motivation + pct * 150.0).min(100.0); Ok("Зарплата повышена".into()) } None => Err("Не найден".into()) } }
            "set_head" => { let id = u("id"); let role = self.staff.iter().find(|e| e.id == id).map(|e| e.role.clone());
                match role { Some(r) => { for e in &mut self.staff { if e.role == r { e.head = e.id == id; } } Ok("Назначен руководитель отдела".into()) } None => Err("Не найден".into()) } }
            "research" => self.start_research(&s("id")),
            "buy_dataset" => self.buy_dataset(&s("id")),
            "data_job" => self.data_job(&s("kind"), f("amount")),
            "estimate_model" => { let cfg: ModelCfg = serde_json::from_value(cmd.get("cfg").cloned().unwrap_or(Value::Null)).unwrap_or_default();
                return json!({"ok": true, "plan": self.plan(&cfg)}); }
            "start_model" => { let cfg: ModelCfg = serde_json::from_value(cmd.get("cfg").cloned().unwrap_or(Value::Null)).unwrap_or_default(); self.start_model(cfg) }
            "cancel_model" => { let id = u("id"); match self.models.iter_mut().find(|m| m.id == id && m.status == "training") { Some(m) => { m.status = "cancelled".into(); Ok("Обучение остановлено".into()) } None => Err("Нет такой задачи".into()) } }
            "set_api" => self.set_api(u("id"), cmd),
            "publish_weights" => self.publish_weights(u("id"), &s("license"), b("hf"), &s("card"), b("dataset")),
            "publish_bench" => { let id = u("id"); match self.models.iter_mut().find(|m| m.id == id && m.status == "done") {
                Some(m) if !m.bench_published => { m.bench_published = true; let q = m.eval.as_ref().map(|e| e.quality).unwrap_or(0.0); self.reputation = (self.reputation + q * 3.0).min(100.0); Ok("Результаты опубликованы".into()) }
                Some(_) => Err("Уже опубликовано".into()), None => Err("Модель не найдена".into()) } }
            "take_loan" => self.take_loan(f("amount")),
            "repay_loan" => { let i = u("idx") as usize; let amt = f("amount");
                if i >= self.loans.len() { Err("Нет кредита".into()) } else if amt > self.cash { Err("Недостаточно средств".into()) }
                else { let a = amt.min(self.loans[i].principal); self.loans[i].principal -= a; self.cash -= a; if self.loans[i].principal <= 0.01 { self.loans.remove(i); } Ok(format!("Погашено {}", fmt_money(a))) } }
            "ipo" => self.ipo(&s("exchange"), f("float_pct"), f("price")),
            "accept_round" => self.accept_round(u("idx") as usize),
            "buyback" => self.buyback(f("amount")),
            "issue_shares" => self.issue_shares(f("count")),
            "dividend" => { if !self.stock.public { Err("Только для публичной компании".into()) } else { self.stock.dividend_per_share = f("per_share").max(0.0); Ok("Дивидендная политика обновлена".into()) } }
            "deal" => self.deal(&s("target"), &s("kind")),
            "take_job" => self.take_job(&s("id"), &s("mode")),
            "quit_job" => { if self.job.is_empty() { Err("Вы не работаете".into()) } else { self.job.clear(); Ok("Вы уволились и полностью посвящаете время компании".into()) } }
            "take_contract" => self.take_contract(u("id")),
            "drop_contract" => { let id = u("id"); let n = self.contracts.len(); self.contracts.retain(|c| c.id != id);
                if self.contracts.len() < n { self.reputation = (self.reputation - 1.0).max(0.0); Ok("Контракт расторгнут. Репутация −1".into()) } else { Err("Не найден".into()) } }
            "currency" => { let c = s("code"); if ["USD", "EUR", "GBP", "JPY", "RUB", "CNY"].contains(&c.as_str()) { self.currency = c; Ok("Валюта изменена".into()) } else { Err("Неизвестная валюта".into()) } }
            other => Err(format!("Неизвестная команда {}", other)),
        };
        match res { Ok(m) => json!({"ok": true, "msg": m}), Err(e) => json!({"ok": false, "msg": e}) }
    }

    fn spend(&mut self, amount: f64, capex: bool) -> Result<(), String> {
        if amount > self.cash { return Err(format!("Недостаточно средств: нужно {}, есть {}", fmt_money(amount), fmt_money(self.cash))); }
        self.cash -= amount;
        if capex { self.today_cost.capex += amount; } else { self.today_cost.other += amount; }
        Ok(())
    }

    pub fn hw_price(&self, d: &data::Device) -> f64 {
        let disc = if self.perks.supply_discount_until > self.day { 0.9 } else { 1.0 };
        let age = (self.yf() - d.year as f64).max(0.0);
        // street price declines ~15%/yr after launch, floor 20%
        d.price() * self.eff("hwprice") * disc * (0.85f64.powf(age)).max(0.2)
    }

    fn buy_device(&mut self, id: &str, qty: u32) -> Result<String, String> {
        let d = data::device(id).ok_or("Нет устройства")?;
        if d.year > self.year() { return Err(format!("{} выйдет только в {} году", d.name, d.year)); }
        if d.rent_only { return Err(format!("{} доступен только в облаке (аренда)", d.name)); }
        if self.device_count() + qty > self.device_slots() { return Err(format!("Нет свободных слотов в серверах: {} из {}. Купите серверы.", self.device_count(), self.device_slots())); }
        if id == "gb200" && !self.liquid_capacity() { return Err("GB200 требует жидкостного охлаждения (дата-центр с жидкостным охлаждением)".into()); }
        let add_kw = d.power_w() * qty as f64 / 1000.0 * self.pue();
        if self.it_power_kw() * self.pue() + add_kw > self.power_capacity_kw() { return Err(format!("Не хватает электрической мощности: лимит {:.1} kW", self.power_capacity_kw())); }
        let cost = self.hw_price(d) * qty as f64;
        self.spend(cost, true)?;
        self.device_book += cost;
        *self.devices.entry(id.into()).or_insert(0) += qty;
        Ok(format!("Куплено {} × {} за {}", qty, d.name, fmt_money(cost)))
    }
    fn sell_device(&mut self, id: &str, qty: u32) -> Result<String, String> {
        let d = data::device(id).ok_or("Нет устройства")?;
        let have = self.devices.get(id).copied().unwrap_or(0);
        let free = have.saturating_sub(self.used_devices(id).saturating_sub(self.rented.get(id).copied().unwrap_or(0)));
        let q = qty.min(free);
        if q == 0 { return Err("Нет свободных устройств для продажи".into()); }
        let value = self.hw_price(d) * 0.6 * q as f64;
        let share = q as f64 / self.device_count().max(1) as f64;
        self.device_book *= 1.0 - share;
        *self.devices.get_mut(id).unwrap() -= q;
        self.cash += value;
        self.today_rev.other += value;
        Ok(format!("Продано {} × {} за {}", q, d.name, fmt_money(value)))
    }
    fn rent_device(&mut self, id: &str, qty: u32) -> Result<String, String> {
        let d = data::device(id).ok_or("Нет устройства")?;
        if d.year > self.year() { return Err(format!("{} ещё не существует", d.name)); }
        if self.yf() < 2006.6 { return Err("Облачные вычисления появятся с запуском Amazon EC2 (август 2006)".into()); }
        if d.kind == data::DevKind::Cpu || (d.rent_hour == 0.0 && d.kind == data::DevKind::Gpu) { return Err("Это устройство не сдаётся в аренду облаками".into()); }
        *self.rented.entry(id.into()).or_insert(0) += qty;
        Ok(format!("Арендовано {} × {} (${:.2}/час за устройство)", qty, d.name, d.rent()))
    }
    fn buy_server(&mut self, id: &str, qty: u32) -> Result<String, String> {
        let s = data::server(id).ok_or("Нет сервера")?;
        if s.year > self.year() { return Err(format!("Платформа появится в {}", s.year)); }
        if s.liquid && !self.liquid_capacity() { return Err("Нужен дата-центр с жидкостным охлаждением".into()); }
        if self.server_count() + qty > self.server_capacity() { return Err(format!("Помещение вмещает максимум {} серверов", self.server_capacity())); }
        let add_kw = s.watts * qty as f64 / 1000.0 * self.pue();
        if self.it_power_kw() * self.pue() + add_kw > self.power_capacity_kw() { return Err(format!("Не хватает электрической мощности: лимит {:.1} kW", self.power_capacity_kw())); }
        let cost = s.cost * qty as f64 * self.eff("hwprice");
        self.spend(cost, true)?;
        self.device_book += cost;
        *self.servers.entry(id.into()).or_insert(0) += qty;
        Ok(format!("Куплено {} × {}", qty, s.name))
    }
    fn move_premise(&mut self, id: &str, buy: bool) -> Result<String, String> {
        let idx = PREMISES.iter().position(|p| p.id == id).ok_or("Нет помещения")?;
        let p = &PREMISES[idx];
        if idx > self.premise + 1 { return Err("Помещения открываются по порядку".into()); }
        if self.staff.len() as u32 > p.max_staff { return Err("Слишком много сотрудников для этого помещения".into()); }
        if self.server_count() > p.max_servers + self.datacenters.iter().map(|d| d.server_slots).sum::<u32>() { return Err("Серверы не поместятся".into()); }
        let cost = if buy { p.buy } else { p.rent_month * 2.0 };
        self.spend(cost, buy)?;
        if self.premise_owned && !buy { let back = self.premise_ref().buy * 0.7; self.cash += back; }
        self.premise = idx;
        self.premise_owned = buy;
        self.log("company", &format!("Переезд: {}", p.name), &format!("Площадь {} м², до {} сотрудников, {} kW", p.area_m2, p.max_staff, p.power_kw), false);
        Ok(format!("Компания переехала: {}", p.name))
    }
    fn build_dc(&mut self, name: &str, mw: f64, liquid: bool) -> Result<String, String> {
        if self.premise < 4 { return Err("Для строительства нужен как минимум Большой офис (штат инженеров и площадка)".into()); }
        if self.yf() < 1995.0 { return Err("Недоступно до 1995".into()); }
        if liquid && self.yf() < 2015.0 { return Err("Жидкостное охлаждение стоек доступно с 2015".into()); }
        let mw = mw.clamp(1.0, 5000.0);
        let cost = mw * if liquid { 11e6 } else { 8e6 } * interp(&[(1995.0, 0.6), (2010.0, 0.8), (2024.0, 1.0)], self.yf(), 1.03);
        self.spend(cost, true)?;
        let kw_rack = if liquid { 120.0 } else { 15.0 };
        let racks = (mw * 1000.0 / kw_rack).floor() as u32;
        let dc = DataCenter { name: if name.is_empty() { format!("DC-{}", self.datacenters.len() + 1) } else { name.into() }, mw, liquid,
            pue: if liquid { 1.15 } else { 1.4 }, racks, server_slots: racks * if liquid { 2 } else { 4 }, build_cost: cost,
            days_left: (180.0 + mw * 3.0).min(900.0), reliability: if mw > 50.0 { 99.995 } else { 99.98 }, latency_ms: 2.0,
            network_tbps: mw * 0.8, area_m2: mw * 1000.0 / kw_rack * 3.0 };
        let msg = format!("Строительство {} ({:.0} MW, {} стоек) начато, срок {:.0} дней", dc.name, mw, racks, dc.days_left);
        self.datacenters.push(dc);
        Ok(msg)
    }
    fn hire(&mut self, id: u32) -> Result<String, String> {
        if self.staff.len() as u32 >= self.premise_ref().max_staff { return Err("Нет места: переезжайте в большее помещение".into()); }
        let i = self.candidates.iter().position(|c| c.id == id).ok_or("Кандидат не найден")?;
        let e = self.candidates.remove(i);
        let fee = e.salary * 0.1;
        self.spend(fee, false)?;
        let msg = format!("Нанят {} ({})", e.name, data::role(&e.role).map(|r| r.name).unwrap_or(""));
        let mut e = e; e.hired_day = self.day;
        self.staff.push(e);
        Ok(msg)
    }
    fn start_research(&mut self, id: &str) -> Result<String, String> {
        let r = data::research(id).ok_or("Нет исследования")?;
        if self.researched(id) { return Err("Уже исследовано".into()); }
        if self.research_active.iter().any(|a| a.id == id) { return Err("Уже идёт".into()); }
        for q in r.req { if !self.researched(q) { return Err(format!("Требуется: {}", data::research(q).map(|x| x.name).unwrap_or(q))); } }
        let researchers = self.staff.iter().filter(|e| matches!(data::role(&e.role).map(|r| r.skill), Some("ml") | Some("research"))).count() as u32;
        if researchers < r.staff.min(3) { return Err(format!("Нужно минимум {} исследователей/ML-инженеров", r.staff.min(3))); }
        // Ahead-of-history research is possible but much harder.
        let ahead = (r.year - self.year()).max(0) as f64;
        let cost_mult = (1.0 + 0.6 * ahead).min(20.0) * salary_year_factor(self.yf(), "rs");
        let mut cost = r.cost * cost_mult;
        let mut days = r.days as f64 * (1.0 + 0.25 * ahead);
        if self.perks.research_credits > 0 { self.perks.research_credits -= 1; cost *= 0.6; days *= 0.8; }
        self.spend(cost, false)?;
        self.today_cost.research += cost; self.today_cost.other -= cost; self.rnd_spent += cost;
        self.research_active.push(ActiveResearch { id: id.into(), progress: 0.0, days_total: days });
        Ok(format!("Начато: {} ({}, ~{:.0} дней)", r.name, fmt_money(cost), days))
    }
    fn buy_dataset(&mut self, id: &str) -> Result<String, String> {
        let d = data::dataset(id).ok_or("Нет датасета")?;
        if d.year > self.year() { return Err(format!("{} появится в {}", d.name, d.year)); }
        if self.datasets.iter().any(|x| x == id) { return Err("Уже подключён".into()); }
        let storage = d.size_tb * interp(&[(1990.0, 1e7), (2000.0, 1e5), (2010.0, 1e4), (2020.0, 2e3), (2026.0, 800.0)], self.yf(), 0.9);
        let cost = d.cost + storage;
        self.spend(cost, false)?;
        self.today_cost.data += cost; self.today_cost.other -= cost;
        self.datasets.push(id.into());
        Ok(format!("{} подключён. Хранилище {:.2} TB: {}", d.name, d.size_tb, fmt_money(cost)))
    }
    fn data_job(&mut self, kind: &str, amount: f64) -> Result<String, String> {
        let y = self.yf();
        let (unit_cost, days) = match kind {
            "collect_text" => (interp(&[(1990.0, 5e6), (2000.0, 5e5), (2010.0, 5e4), (2020.0, 1e4)], y, 0.9), 30.0 + amount * 2.0), // per billion tokens
            "synth_text" => { if !self.researched("synth") && y < 2022.0 { return Err("Синтетические данные требуют LLM-генератора (исследование Synthetic Data)".into()); } (2e4, 20.0 + amount) }
            "collect_images" => (interp(&[(1990.0, 1e6), (2010.0, 2e4), (2020.0, 5e3)], y, 0.95), 30.0 + amount * 3.0), // per million images
            "collect_audio" => (interp(&[(1990.0, 500.0), (2010.0, 100.0), (2020.0, 30.0)], y, 0.95), 30.0 + amount / 500.0), // per hour
            "clean" => (0.0, 0.0),
            _ => return Err("Неизвестный тип задачи".into()),
        };
        if amount <= 0.0 { return Err("Укажите объём".into()); }
        let total = unit_cost * amount;
        if total > self.cash { return Err(format!("Нужно {}", fmt_money(total))); }
        self.data_jobs.push(DataJob { kind: kind.into(), amount, days_left: days.min(720.0), cost_day: total / days.min(720.0) });
        Ok(format!("Задача запущена: {} ({} в течение {:.0} дней)", kind, fmt_money(total), days.min(720.0)))
    }

    pub fn plan(&self, cfg: &ModelCfg) -> Plan {
        let r = |id: &str| self.researched(id);
        let fr = |id: &str| self.free_devices(id);
        let ctx = model::Ctx { year: self.year(), researched: &r, free_devices: &fr, infra_bonus: self.infra_bonus() + self.bon.mfu, power_price: self.power_price(),
            pue: self.pue(), custom_text_b: self.custom_text_b, custom_images_m: self.custom_images_m, custom_audio_h: self.custom_audio_h,
            owned_datasets: &self.datasets };
        model::plan(cfg, &ctx)
    }
    fn start_model(&mut self, cfg: ModelCfg) -> Result<String, String> {
        let plan = self.plan(&cfg);
        if !plan.errors.is_empty() { return Err(plan.errors.join("\n")); }
        if self.models.iter().any(|m| m.cfg.name == cfg.name && m.status != "cancelled") { return Err("Модель с таким именем уже есть".into()); }
        let mut q_sum = 0.0; let mut w = 0.0; let mut legal = false;
        for id in &cfg.datasets { if let Some(d) = data::dataset(id) { let wt = d.tokens_b.max(d.items / 1e6).max(0.001); q_sum += d.quality * wt; w += wt; if !d.commercial_ok && cfg.license != "research" { legal = true; } } }
        if cfg.use_custom { q_sum += 0.7 * self.custom_text_b.max(0.0001); w += self.custom_text_b.max(0.0001); }
        let dq = (if w > 0.0 { q_sum / w } else { 0.5 } + self.bon.data).min(1.0);
        let id = self.next_id; self.next_id += 1;
        let n = cfg.device_count.max(1);
        let msg = format!("Обучение {} запущено: {:.1} дней, {:.2e} FLOP", cfg.name, plan.days, plan.flops);
        self.models.push(Model { id, plan, status: "training".into(), progress: 0.0, started: self.day, finished: 0, devices_used: n,
            data_quality: dq, eval: None, bench_published: false, bench_history: vec![], api: Api::default(), open: OpenWeights::default(),
            legal_risk: legal, spent: 0.0, cfg });
        Ok(msg)
    }
    fn set_api(&mut self, id: u32, cmd: &Value) -> Result<String, String> {
        let backend_ok = self.staff_power(&["product", "infra"]) > 0.2 || self.staff.len() <= 2;
        if cmd.get("sub_enabled").and_then(|v| v.as_bool()) == Some(true) && !self.researched("prod_saas") { return Err("Подписки требуют исследования «SaaS-подписки»".into()); }
        if cmd.get("enterprise").and_then(|v| v.as_bool()) == Some(true) && !self.researched("prod_enterprise") { return Err("Корпоративные тарифы требуют исследования «Корпоративные развёртывания»".into()); }
        let m = self.models.iter_mut().find(|m| m.id == id && m.status == "done").ok_or("Модель не найдена или не обучена")?;
        let g = |k: &str| cmd.get(k).and_then(|v| v.as_f64());
        let gb = |k: &str| cmd.get(k).and_then(|v| v.as_bool());
        if let Some(v) = gb("enabled") { m.api.enabled = v; }
        if let Some(v) = g("price_in") { m.api.price_in = v.max(0.0); }
        if let Some(v) = g("price_out") { m.api.price_out = v.max(0.0); }
        if let Some(v) = g("price_unit") { m.api.price_unit = v.max(0.0); }
        if let Some(v) = gb("sub_enabled") { m.api.sub_enabled = v; }
        if let Some(v) = g("sub_price") { m.api.sub_price = v.max(0.0); }
        if let Some(v) = gb("enterprise") { m.api.enterprise = v; }
        if let Some(v) = gb("free_tier") { m.api.free_tier = v; }
        if let Some(v) = g("rpm") { m.api.rpm = v.max(1.0); }
        if let Some(v) = g("tpm") { m.api.tpm = v.max(100.0); }
        if let Some(v) = cmd.get("moderation").and_then(|v| v.as_str()) { m.cfg.moderation = v.into(); }
        if let Some(v) = gb("adult") { m.cfg.adult = v; }
        if gb("new_key") == Some(true) { let k = format!("sk-{:016x}", self.rng.next()); m.api.keys.push(k); }
        Ok(if backend_ok { "Настройки API сохранены".into() } else { "Сохранено, но для работы API нужен Backend/DevOps сотрудник".into() })
    }
    fn publish_weights(&mut self, id: u32, license: &str, hf: bool, card: &str, dataset: bool) -> Result<String, String> {
        let y = self.yf();
        if hf && !self.researched("prod_hub") { return Err("Публикация в хабе требует исследования «Хаб открытых моделей»".into()); }
        let m = self.models.iter_mut().find(|m| m.id == id && m.status == "done").ok_or("Модель не найдена")?;
        if hf && y < 2017.0 { return Err("Hugging Face Hub ещё не существует (модельный хаб появился позже); публикуйте на собственном сайте".into()); }
        m.open.published = true; m.open.hf = hf; m.open.license = if license.is_empty() { "apache-2.0".into() } else { license.into() };
        m.open.card = card.into(); m.open.version += 1; m.open.dataset_published |= dataset;
        m.cfg.license = m.open.license.clone();
        let q = m.eval.as_ref().map(|e| e.quality).unwrap_or(0.0);
        let name = m.cfg.name.clone();
        self.reputation = (self.reputation + 2.0 + q * 5.0).min(100.0);
        self.log("model", &format!("Открытые веса: {}", name), "Веса опубликованы. Популярность растёт, эксклюзивность API снижается.", false);
        Ok("Веса опубликованы".into())
    }
    fn take_loan(&mut self, amount: f64) -> Result<String, String> {
        let limit = (self.annual_revenue() * 2.0 + self.device_book * 0.5 + self.valuation * 0.1 + 20_000.0) - self.debt();
        if amount <= 0.0 || amount > limit { return Err(format!("Банк одобряет до {}", fmt_money(limit.max(0.0)))); }
        let diff = [0.0, 0.01, 0.025, 0.04][self.cfg.difficulty.min(3) as usize];
        let rate = base_rate(self.yf()) + 0.03 + diff + if self.cfg.bonus == "bad_credit" { 0.05 } else { 0.0 };
        self.loans.push(Loan { principal: amount, rate, taken: self.day, term_days: 1825 });
        self.cash += amount;
        Ok(format!("Кредит {} под {:.2}% годовых на 5 лет", fmt_money(amount), rate * 100.0))
    }
    fn ipo(&mut self, ex: &str, float_pct: f64, price: f64) -> Result<String, String> {
        if self.stock.public { return Err("Уже публичная".into()); }
        let e = data::EXCHANGES.iter().find(|e| e.id == ex).ok_or("Нет биржи")?;
        if e.founded > self.year() { return Err("Биржа ещё не существует".into()); }
        if self.valuation < e.min_valuation * interp(&[(1990.0, 0.3), (2024.0, 1.0)], self.yf(), 1.0) { return Err(format!("Требуемая оценка для {}: от {}", e.name, fmt_money(e.min_valuation))); }
        if self.count_skill("finance") == 0 || self.count_skill("legal") == 0 { return Err("Для IPO нужны финансист и юрист".into()); }
        let fp = float_pct.clamp(0.05, 0.6);
        let fair = self.valuation / self.stock.shares;
        let p = if price > 0.0 { price } else { fair };
        let demand = (fair / p).clamp(0.2, 1.5);
        let new_shares = self.stock.shares * fp / (1.0 - fp);
        let sold = new_shares * demand.min(1.0);
        let raised = sold * p * (1.0 - e.fee);
        self.stock.shares += sold;
        self.stock.investors.push(Investor { name: "Институциональные инвесторы".into(), kind: "institutional".into(), shares: sold * 0.7 });
        self.stock.investors.push(Investor { name: "Частные инвесторы".into(), kind: "retail".into(), shares: sold * 0.3 });
        self.stock.public = true; self.stock.exchange = e.name.into(); self.stock.ipo_day = self.day;
        self.stock.price = p * (1.0 + (demand - 1.0) * 0.5);
        self.last_post_money = self.stock.price * self.stock.shares; self.last_round_day = self.day;
        self.cash += raised; self.today_rev.investment += raised;
        self.log("market", &format!("IPO на {}", e.name), &format!("Тикер {}, привлечено {}, цена {:.2}", self.stock.ticker, fmt_money(raised), self.stock.price), false);
        Ok(format!("IPO завершено: привлечено {}{}", fmt_money(raised), if demand < 1.0 { " (спрос ниже предложения — цена завышена)" } else { "" }))
    }
    fn accept_round(&mut self, idx: usize) -> Result<String, String> {
        if idx >= self.stock.offers.len() { return Err("Нет предложения".into()); }
        let o = self.stock.offers.remove(idx);
        let post = o.pre_money + o.amount;
        let new = self.stock.shares * o.amount / o.pre_money;
        self.stock.shares += new;
        self.stock.investors.push(Investor { name: o.investor.clone(), kind: "vc".into(), shares: new });
        self.cash += o.amount; self.today_rev.investment += o.amount;
        self.last_post_money = post; self.last_round_day = self.day;
        let pct = new / self.stock.shares * 100.0;
        self.log("finance", "Раунд закрыт", &format!("{}: {} за {:.1}% (post-money {})", o.investor, fmt_money(o.amount), pct, fmt_money(post)), false);
        Ok(format!("Получено {} за {:.1}%", fmt_money(o.amount), pct))
    }
    fn buyback(&mut self, amount: f64) -> Result<String, String> {
        if !self.stock.public { return Err("Только после IPO".into()); }
        self.spend(amount, false)?;
        let n = amount / self.stock.price;
        self.stock.shares -= n;
        let float: f64 = self.stock.investors.iter().map(|i| i.shares).sum();
        for i in &mut self.stock.investors { i.shares -= n * i.shares / float.max(1.0); }
        self.stock.price *= 1.0 + 0.5 * n / self.stock.shares;
        Ok(format!("Выкуплено {:.0} акций", n))
    }
    fn issue_shares(&mut self, count: f64) -> Result<String, String> {
        if !self.stock.public { return Err("Только после IPO".into()); }
        if count <= 0.0 || count > self.stock.shares * 0.3 { return Err("Не более 30% от текущего количества".into()); }
        let p = self.stock.price * 0.95;
        let raised = count * p * 0.97;
        self.stock.shares += count;
        self.stock.investors.push(Investor { name: "SPO инвесторы".into(), kind: "institutional".into(), shares: count });
        self.stock.price *= self.stock.shares / (self.stock.shares + count * 0.5);
        self.cash += raised; self.today_rev.investment += raised;
        Ok(format!("Допэмиссия: привлечено {}", fmt_money(raised)))
    }
    fn deal(&mut self, target: &str, kind: &str) -> Result<String, String> {
        let yr = self.year();
        let p = 0.35 + self.reputation / 200.0;
        let roll = self.rng.f();
        match kind {
            "joint_research" => {
                let u = UNIVERSITIES.iter().find(|u| u.0 == target).ok_or("Университет не найден")?;
                let cost = 20_000.0 * salary_year_factor(self.yf(), "rs");
                self.spend(cost, false)?;
                if roll < p + 0.2 { self.perks.research_credits += 1; Ok(format!("Соглашение с {}: следующее исследование −40% стоимости, −20% времени", u.0)) } else { Err(format!("{} отклонил предложение (взнос {} потерян)", u.0, fmt_money(cost))) }
            }
            "supply" => {
                if !["nvidia", "amd", "intel"].contains(&target) { return Err("Поставщик оборудования: NVIDIA, AMD, Intel".into()); }
                if self.device_count() < 8 && roll > p { return Err("Поставщик не заинтересован в малых объёмах".into()); }
                self.perks.supply_discount_until = self.day + 365;
                Ok("Контракт на поставку: −10% на оборудование в течение года".into())
            }
            "cloud" => {
                let c = CLOUDS.iter().find(|c| c.0 == target).ok_or("Провайдер не найден")?;
                if c.1 > yr { return Err("Провайдер ещё не существует".into()); }
                if roll > p + 0.2 { return Err("Отказ: недостаточный объём потребления".into()); }
                self.perks.cloud_discount_until = self.day + 365;
                Ok(format!("{}: −25% на аренду вычислений на год", c.0))
            }
            "license" => {
                let ci = self.competitors.iter().position(|c| c.id == target && c.active).ok_or("Компания недоступна")?;
                let best = self.models.iter().filter_map(|m| m.eval.as_ref()).map(|e| e.quality).fold(0.0, f64::max);
                if best < self.competitors[ci].quality * 0.9 { return Err("Ваши технологии не интересны этой компании".into()); }
                if roll > p { self.competitors[ci].relation -= 5.0; return Err("Переговоры сорваны".into()); }
                let v = self.competitors[ci].valuation * 0.002 * best;
                self.cash += v; self.today_rev.licensing += v; self.competitors[ci].relation += 10.0;
                Ok(format!("Лицензионная сделка: {}", fmt_money(v)))
            }
            "acquire" => {
                let ci = self.competitors.iter().position(|c| c.id == target && c.active).ok_or("Компания недоступна")?;
                let info = COMPANIES.iter().find(|x| x.id == target).unwrap();
                if info.size > 0.6 { return Err("Слишком крупная компания для поглощения".into()); }
                let price = self.competitors[ci].valuation * 1.3;
                self.spend(price, true)?;
                self.competitors[ci].active = false; self.competitors[ci].acquired_by_player = true;
                self.reputation = (self.reputation + 10.0).min(100.0);
                self.perks.bonus_loss += 0.01 * info.strength;
                self.log("market", &format!("Поглощение {}", info.name), &format!("Сделка {} (событие игры)", fmt_money(price)), false);
                Ok(format!("{} поглощена за {}", info.name, fmt_money(price)))
            }
            "government" => {
                if self.reputation < 25.0 { return Err("Нужна репутация ≥ 25".into()); }
                if self.count_skill("legal") == 0 { return Err("Нужен юрист".into()); }
                if roll > p { return Err("Тендер проигран".into()); }
                let v = market_size("llm", self.yf()) * 0.0005 / 365.0 * (1.0 + self.reputation / 50.0);
                self.perks.gov_contract_until = self.day + 365; self.perks.gov_contract_day = v;
                Ok(format!("Госконтракт на год: {} в день", fmt_money(v)))
            }
            _ => Err("Неизвестный тип сделки".into()),
        }
    }

    // ------------------------------------------------------------------ queries
    pub fn summary(&self) -> Value {
        let last = self.days_hist.last().cloned().unwrap_or((self.day, 0.0, 0.0, self.cash));
        json!({
            "date": calendar::fmt(self.day), "day": self.day, "year": self.year(),
            "cash": self.cash, "rev_day": last.1, "cost_day": last.2, "profit_day": last.1 - last.2,
            "staff": self.staff.len(), "devices": self.total_devices(), "models": self.models.iter().filter(|m| m.status == "done").count(),
            "training": self.models.iter().filter(|m| m.status == "training").count(),
            "valuation": self.valuation, "reputation": self.reputation, "currency": self.currency, "game_over": self.game_over,
            "premise": self.premise_ref().name, "news_count": self.news.len(), "job": self.job, "sections": self.sections(),
        })
    }

    pub fn sections(&self) -> Vec<&'static str> {
        ["dashboard", "job", "company", "research", "models", "datasets", "hardware", "premises", "datacenters", "finance", "api",
         "benchmarks", "exchange", "competitors", "contacts", "events", "settings"].into_iter().filter(|s| self.bon.has_section(s)).collect()
    }

    pub fn catalog(&self) -> Value {
        let y = self.year();
        let yf = self.yf();
        let devs: Vec<Value> = DEVICES.iter().map(|d| json!({"d": d, "available": d.year <= y, "street_price": self.hw_price(d),
            "owned": self.devices.get(d.id).copied().unwrap_or(0), "rented": self.rented.get(d.id).copied().unwrap_or(0), "free": self.free_devices(d.id)})).collect();
        let research: Vec<Value> = data::RESEARCH.iter().map(|r| json!({"r": r, "done": self.researched(r.id),
            "active": self.research_active.iter().find(|a| a.id == r.id).map(|a| a.progress),
            "reqs_met": r.req.iter().all(|q| self.researched(q)), "ahead_years": (r.year - y).max(0), "unlocks": techs::unlock_text(r.id),
            "price": r.cost * (1.0 + 0.6 * (r.year - y).max(0) as f64).min(20.0) * salary_year_factor(yf, "rs"),
            "req_names": r.req.iter().map(|q| data::research(q).map(|x| x.name).unwrap_or(q)).collect::<Vec<_>>()})).collect();
        let datasets: Vec<Value> = data::DATASETS.iter().map(|d| json!({"d": d, "available": d.year <= y, "owned": self.datasets.iter().any(|x| x == d.id)})).collect();
        let comps: Vec<Value> = self.competitors.iter().map(|c| { let info = COMPANIES.iter().find(|x| x.id == c.id).unwrap();
            let rv = data::real_valuation(c.id.as_str(), yf);
            json!({"info": info, "state": c, "real_val": rv.map(|x| x.0), "val_note": rv.map(|x| x.1).unwrap_or("Нет публичных данных — оценка симуляции")}) }).collect();
        let types: Vec<Value> = data::MODEL_TYPES.iter().map(|t| json!({"t": t, "unlocked": self.researched(t.req), "req_name": data::research(t.req).map(|r| r.name).unwrap_or(""),
            "archs": data::ARCHS.iter().filter(|a| a.types.contains(&t.id)).map(|a| json!({"id": a.id, "name": a.name, "ok": self.researched(a.req), "req": data::research(a.req).map(|r| r.name).unwrap_or("")})).collect::<Vec<_>>()})).collect();
        let jobs: Vec<Value> = techs::JOBS.iter().filter(|j| j.4 <= y).map(|j| json!({"id": j.0, "title": j.1, "full": self.job_salary(j.0, "full"), "part": self.job_salary(j.0, "part"),
            "ok": j.3.is_empty() || self.researched(j.3), "req": data::research(j.3).map(|r| r.name).unwrap_or("")})).collect();
        json!({
            "devices": devs, "servers": data::SERVERS, "premises": PREMISES, "research": research, "archs": data::ARCHS,
            "model_types": data::MODEL_TYPES, "datasets": datasets, "benchmarks": data::BENCHMARKS, "roles": data::ROLES,
            "exchanges": data::EXCHANGES, "countries": data::COUNTRIES, "companies": comps,
            "universities": UNIVERSITIES.iter().filter(|u| u.1 <= y).map(|u| u.0).collect::<Vec<_>>(),
            "vcs": VCS.iter().filter(|u| u.1 <= y).map(|u| u.0).collect::<Vec<_>>(),
            "clouds": CLOUDS.iter().filter(|u| u.1 <= y).map(|u| u.0).collect::<Vec<_>>(),
            "accessed": data::DATA_ACCESSED,
            "ref_prices": data::MODEL_TYPES.iter().map(|t| (t.id, ref_price(t.id, self.yf()))).collect::<BTreeMap<_, _>>(),
            "frontier": data::MODEL_TYPES.iter().map(|t| (t.id, frontier(t.id, self.yf()))).collect::<BTreeMap<_, _>>(),
            "loan_rate": base_rate(self.yf()) + 0.03,
            "sections": self.sections(), "tabs": techs::TABS, "types": types, "jobs": jobs, "bonus": &self.bon,
            "options": techs::OPTION_REQS.iter().map(|(n, id)| json!({"name": n, "id": id, "ok": self.researched(id)})).collect::<Vec<_>>(),
            "valuation_parts": {"book": self.book_value(), "revenue": self.annual_revenue_ops(), "multiple": self.revenue_multiple(),
                "last_round": self.last_post_money, "profit": self.annual_profit(), "rnd": self.rnd_spent},
            "capacity": {"power_kw": self.power_capacity_kw(), "it_kw": self.it_power_kw(), "pue": self.pue(), "servers": self.server_count(),
                "server_cap": self.server_capacity(), "slots": self.device_slots(), "device_count": self.device_count(), "power_price": self.power_price(),
                "liquid": self.liquid_capacity(), "infra_bonus": self.infra_bonus(), "mgmt": self.mgmt_factor()},
        })
    }

    /// Ranking per benchmark: player's models + simulated competitor scores.
    pub fn ranking(&self) -> Value {
        let y = self.yf();
        let mut out = vec![];
        for b in data::BENCHMARKS {
            if b.year > self.year() { continue; }
            let mut rows: Vec<(String, f64, bool)> = vec![];
            for m in &self.models {
                if let Some(e) = &m.eval { if let Some(s) = e.benches.iter().find(|x| x.0 == b.id) { rows.push((format!("{} ({})", m.cfg.name, self.cfg.company), s.1, true)); } }
            }
            let t = b.types[0];
            for c in self.competitors.iter().filter(|c| c.active) {
                let info = COMPANIES.iter().find(|x| x.id == c.id).unwrap();
                if !info.ai_lab { continue; }
                let frac = (frontier(t, y) * (0.75 + 0.25 * info.strength) * (1.0 - b.difficulty * 0.3)).clamp(0.0, 1.0);
                let score = if b.lower_better { b.floor - (b.floor - b.ceil) * frac } else { b.floor + (b.ceil - b.floor) * frac };
                rows.push((info.name.to_string(), (score * 10.0).round() / 10.0, false));
            }
            if b.lower_better { rows.sort_by(|a, b| a.1.partial_cmp(&b.1).unwrap()); } else { rows.sort_by(|a, b| b.1.partial_cmp(&a.1).unwrap()); }
            out.push(json!({"id": b.id, "name": b.name, "lower_better": b.lower_better, "rows": rows}));
        }
        json!(out)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn early_years_job_and_contracts() {
        let mut g = Game::new(Config { start_year: 1990, capital: 5000.0, ..Default::default() });
        assert!(g.sections().len() == 5, "{:?}", g.sections());
        let r = g.command(&json!({"cmd": "take_job", "id": "programmer", "mode": "part"})); assert_eq!(r["ok"], true, "{}", r);
        let r = g.command(&json!({"cmd": "research", "id": "biz_office"})); assert_eq!(r["ok"], true, "{}", r);
        let id = g.contract_offers[0].id;
        let r = g.command(&json!({"cmd": "take_contract", "id": id})); assert_eq!(r["ok"], true, "{}", r);
        let c0 = g.cash;
        g.tick(365);
        assert!(g.researched("biz_office"));
        assert!(g.sections().contains(&"finance"));
        assert!(g.contracts_done >= 1, "contracts done {}", g.contracts_done);
        assert!(g.cash > c0, "cash {} -> {}", c0, g.cash);
        assert!(g.valuation > 0.0 && g.valuation < 1e6, "val {}", g.valuation);
        let c = g.catalog();
        assert!(c["companies"].as_array().unwrap().iter().any(|x| x["info"]["id"] == "microsoft" && x["real_val"].as_f64().unwrap() > 1e9));
        assert!(c["companies"].as_array().unwrap().iter().any(|x| x["info"]["id"] == "openai" && x["state"]["active"] == false));
    }
    #[test]
    fn run_years() {
        for y in [1990, 2005, 2015, 2023, 2026] {
            let mut g = Game::new(Config { start_year: y, capital: 1e6, ..Default::default() });
            g.tick(800);
            let s = serde_json::to_string(&g).unwrap();
            let g2: Game = serde_json::from_str(&s).unwrap();
            assert_eq!(g2.day, g.day);
            assert!(g.cash.is_finite());
        }
    }
    #[test]
    fn train_small_llm_2023() {
        let mut g = Game::new(Config { start_year: 2023, capital: 5e7, ..Default::default() });
        for id in ["biz_office", "biz_hw", "biz_models", "biz_sales"] { g.research_done.push(id.into()); }
        g.refresh_bonus();
        // hire researchers
        for _ in 0..3 { let id = g.candidates[0].id; let _ = g.hire(id); }
        assert!(g.move_premise("smalloffice", false).is_ok());
        assert!(g.buy_server("srv2", 1).is_ok(), "{:?}", g.buy_server("srv2", 1));
        let r = g.buy_device("rtx4090", 4); assert!(r.is_ok(), "{:?}", r);
        let cfg = ModelCfg { name: "T1".into(), mtype: "llm".into(), arch: "transformer".into(), layers: 12, hidden: 768, heads: 12, kv_heads: 12,
            context: 1024, vocab: 50000, tokenizer: "bpe".into(), train_tokens_b: 2.0, datasets: vec!["pile".into()], use_custom: false,
            optimizer: "adamw".into(), precision: "bf16".into(), lr: 0.0006, batch_tokens_m: 0.5, weight_decay: 0.1, dropout: 0.0,
            device: "rtx4090".into(), device_count: 4, grad_ckpt: true, grad_accum: 8, ..Default::default() };
        let p = g.plan(&cfg);
        assert!(p.errors.is_empty(), "{:?}", p.errors);
        let r = g.command(&json!({"cmd": "start_model", "cfg": cfg}));
        assert_eq!(r["ok"], true, "{}", r);
        g.tick(60);
        let m = &g.models[0];
        assert_eq!(m.status, "done", "progress {}", m.progress);
        let mmlu = m.eval.as_ref().unwrap().benches.iter().find(|b| b.0 == "mmlu").unwrap().1;
        assert!(mmlu < 40.0, "GPT-2-small-class should be near random on MMLU, got {mmlu}");
        let r = g.command(&json!({"cmd": "set_api", "id": m.id, "enabled": true}));
        assert_eq!(r["ok"], true);
        g.tick(30);
    }
}
