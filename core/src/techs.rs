//! Technology tree (~200 technologies). `year` is the historical year the technique became public;
//! researching earlier is possible but costs more. `fx` is a ';'-separated list of mechanical effects:
//!   sec:<section>        unlock a UI section          type:<mtype> / arch:<id> are checked by model gating
//!   loss:-x              global model loss bonus      mfu:+x   training utilisation bonus
//!   data:+x              data quality                 infcost:-x  inference cost reduction (fraction)
//!   mkt:<type|all>:+x    market attractiveness        rspeed:+x research speed
//!   pue:-x  power:-x     energy efficiency / price    job:+x contract:+x  income bonuses
//!   hire:+x candidate skill  fine:-x fines reduction  valuation:+x  rep:+x (one-time)  tps:+x  hf:+x

use serde::Serialize;

#[derive(Serialize, Debug)]
pub struct Research {
    pub id: &'static str,
    pub name: &'static str,
    pub cat: &'static str,
    pub year: i32,
    pub cost: f64,
    pub days: u32,
    pub staff: u32,
    pub req: &'static [&'static str],
    pub fx: &'static str,
    pub effect: &'static str,
    /// Business/organisational techs are never granted for free at game start.
    pub never_free: bool,
}

macro_rules! t {
    ($id:expr, $name:expr, $cat:expr, $year:expr, $cost:expr, $days:expr, $staff:expr, [$($r:expr),*], $fx:expr, $eff:expr) => {
        Research { id: $id, name: $name, cat: $cat, year: $year, cost: $cost as f64, days: $days, staff: $staff, req: &[$($r),*], fx: $fx, effect: $eff, never_free: false }
    };
    (B $id:expr, $name:expr, $year:expr, $cost:expr, $days:expr, [$($r:expr),*], $fx:expr, $eff:expr) => {
        Research { id: $id, name: $name, cat: "Бизнес", year: $year, cost: $cost as f64, days: $days, staff: 1, req: &[$($r),*], fx: $fx, effect: $eff, never_free: true }
    };
}

pub const TABS: &[&str] = &["Бизнес", "Вычисления", "Архитектуры", "Данные", "Языковые модели", "Зрение и генерация",
    "Речь и аудио", "RL и агенты", "Инференс и продукты", "Безопасность", "Наука и роботы"];

const C: &str = "Вычисления";
const A: &str = "Архитектуры";
const D: &str = "Данные";
const L: &str = "Языковые модели";
const V: &str = "Зрение и генерация";
const S: &str = "Речь и аудио";
const R: &str = "RL и агенты";
const I: &str = "Инференс и продукты";
const Z: &str = "Безопасность";
const N: &str = "Наука и роботы";

pub static RESEARCH: &[Research] = &[
    // ---------------------------------------------------------------- Бизнес (открывают вкладки и возможности)
    t!(B "biz_office", "Регистрация и бухгалтерия", 1990, 400, 5, [], "sec:finance;sec:premises", "Открывает вкладки «Финансы» и «Помещения»"),
    t!(B "biz_hw", "Закупка вычислительной техники", 1990, 600, 5, [], "sec:hardware", "Открывает вкладку «Оборудование»"),
    t!(B "biz_market", "Анализ рынка", 1990, 1500, 10, [], "sec:competitors;sec:events", "Открывает «Конкуренты» и «События»"),
    t!(B "biz_network", "Деловые связи", 1990, 2500, 15, ["biz_market"], "sec:contacts", "Открывает «Контакты»: сделки, университеты, поставщики"),
    t!(B "biz_skills", "Повышение квалификации основателя", 1990, 800, 20, [], "job:+0.2", "Зарплата на обычной работе +20%"),
    t!(B "biz_consult", "Консалтинговая практика", 1990, 2000, 15, ["ml"], "contract:+0.15", "Оплата контрактов +15%"),
    t!(B "biz_sales", "Продажи ИИ-решений", 1990, 4000, 25, ["ml"], "sec:api;contract:+0.1", "Открывает «API и продажи»"),
    t!(B "biz_models", "Отдел разработки моделей", 1990, 1500, 10, ["ml"], "sec:models;sec:datasets", "Открывает «Модели» и «Датасеты»"),
    t!(B "biz_hr", "HR и рекрутинг", 1991, 5000, 25, ["biz_office"], "hire:+5", "Кандидаты сильнее (+5 к навыку)"),
    t!(B "biz_lab_mgmt", "Управление исследованиями", 1992, 15000, 45, ["biz_hr"], "rspeed:+0.1", "Скорость исследований +10%"),
    t!(B "biz_pr", "PR и маркетинг", 1992, 8000, 30, ["biz_market"], "mkt:all:+0.03;rep:+2", "Спрос +3%, репутация +2"),
    t!(B "biz_legal", "Юридическая служба", 1992, 10000, 30, ["biz_office"], "fine:-0.2", "Штрафы и иски −20%"),
    t!(B "biz_corpfin", "Корпоративные финансы", 1993, 15000, 40, ["biz_office"], "sec:exchange;valuation:+0.05", "Открывает «Биржу»: инвесторы и IPO"),
    t!(B "biz_dc", "Проектирование дата-центров", 1995, 150000, 90, ["biz_hw"], "sec:datacenters", "Открывает «Дата-центры»"),
    t!(B "biz_opensource", "Open-source стратегия", 1998, 40000, 45, ["biz_pr"], "rep:+3;hf:+0.2", "Публикация весов популярнее на 20%"),
    t!(B "biz_ipo_prep", "Подготовка к IPO (SOX)", 2002, 2_000_000, 120, ["biz_corpfin", "biz_legal"], "valuation:+0.1", "Оценка компании +10%"),
    t!(B "biz_enterprise", "Enterprise-продажи", 2005, 600_000, 90, ["biz_sales"], "contract:+0.2;mkt:all:+0.03", "Контракты +20%, спрос +3%"),
    t!(B "biz_cloud", "Облачная инфраструктура", 2006, 400_000, 90, ["biz_dc"], "infcost:-0.1", "Инференс дешевле на 10%"),
    t!(B "biz_platform", "Платформа для разработчиков", 2010, 1_000_000, 120, ["biz_sales"], "mkt:all:+0.05", "Спрос +5%"),
    t!(B "biz_global", "Международная экспансия", 2000, 2_000_000, 180, ["biz_enterprise"], "mkt:all:+0.1", "Спрос +10%"),
    t!(B "biz_policy", "Работа с регуляторами", 2016, 2_000_000, 120, ["biz_legal"], "fine:-0.3", "Штрафы −30%"),

    // ---------------------------------------------------------------- Вычисления
    t!("hw_blas", "Оптимизированные BLAS", C, 1990, 8000, 30, 1, [], "mfu:+0.02", "Утилизация железа +2%"),
    t!("hw_parallel", "Параллельные вычисления (MPI)", C, 1991, 15000, 45, 1, ["hw_blas"], "mfu:+0.01", "+1% MFU"),
    t!("hw_cluster", "Beowulf-кластеры", C, 1994, 40000, 60, 2, ["hw_parallel"], "mfu:+0.01", "+1% MFU"),
    t!("hw_ups", "Резервирование питания", C, 1995, 40000, 45, 1, ["biz_hw"], "power:-0.02", "Электричество −2%"),
    t!("hw_simd", "SIMD-оптимизация (MMX/SSE)", C, 1997, 20000, 45, 1, ["hw_blas"], "mfu:+0.02", "+2% MFU на CPU"),
    t!("hw_infiniband", "InfiniBand-сети", C, 2005, 200000, 60, 2, ["hw_cluster"], "mfu:+0.01", "+1% MFU"),
    t!("gpgpu", "GPU-вычисления (CUDA)", C, 2007, 50000, 60, 2, ["nn"], "mfu:+0.05", "GPU пригодны для обучения, +5% MFU"),
    t!("hw_freecool", "Free cooling", C, 2008, 300000, 90, 2, ["biz_dc"], "pue:-0.05", "PUE −0.05"),
    t!("hw_sched", "Кластерный планировщик", C, 2010, 200000, 60, 2, ["hw_cluster"], "mfu:+0.01", "+1% MFU"),
    t!("hw_power", "Энергоконтракты (PPA)", C, 2010, 1_000_000, 90, 2, ["biz_dc"], "power:-0.15", "Электричество −15%"),
    t!("dist", "Distributed Training", C, 2012, 300000, 120, 4, ["dl"], "mfu:+0.02", "Шардинг весов, >8 устройств без штрафа"),
    t!("hw_rdma", "RDMA / GPUDirect", C, 2013, 400000, 90, 3, ["hw_infiniband", "gpgpu"], "mfu:+0.02", "+2% MFU"),
    t!("hw_ssd", "NVMe-хранилища", C, 2013, 100000, 45, 2, ["biz_hw"], "data:+0.01;mfu:+0.01", "Быстрая загрузка данных"),
    t!("hw_cudnn", "cuDNN-библиотеки", C, 2014, 200000, 60, 2, ["gpgpu", "dl"], "mfu:+0.03", "+3% MFU"),
    t!("hw_liquid", "Жидкостное охлаждение", C, 2015, 1_000_000, 120, 3, ["biz_dc"], "pue:-0.1", "PUE −0.1"),
    t!("hw_ckpt", "Отказоустойчивость и чекпоинты", C, 2015, 300000, 60, 2, ["dist"], "mfu:+0.01", "+1% MFU"),
    t!("hw_nvlink", "NVLink / NVSwitch", C, 2016, 500000, 90, 3, ["dist"], "mfu:+0.02", "+2% MFU"),
    t!("hw_hbm", "Оптимизация под HBM", C, 2016, 300000, 60, 2, ["gpgpu"], "mfu:+0.01", "+1% MFU"),
    t!("hw_asic", "Собственный ИИ-чип (ASIC)", C, 2016, 50_000_000, 365, 30, ["hw_compiler"], "infcost:-0.25;mfu:+0.03", "Инференс −25%, +3% MFU"),
    t!("mixedprec", "Смешанная точность (FP16/BF16)", C, 2017, 400000, 60, 3, ["gpgpu"], "mfu:+0.02", "Обучение в FP16/BF16"),
    t!("hw_tensorcores", "Тензорные ядра", C, 2017, 300000, 60, 3, ["mixedprec"], "mfu:+0.03", "+3% MFU"),
    t!("hw_compiler", "ML-компиляторы (XLA)", C, 2017, 600000, 90, 4, ["gpgpu"], "mfu:+0.02", "+2% MFU"),
    t!("hw_pipeline", "Pipeline parallelism", C, 2018, 800000, 90, 4, ["dist"], "mfu:+0.02", "+2% MFU"),
    t!("hw_zero", "ZeRO / FSDP", C, 2019, 1_000_000, 90, 4, ["dist"], "mfu:+0.02", "+2% MFU"),
    t!("hw_tensorpar", "Tensor parallelism (Megatron)", C, 2019, 1_000_000, 90, 4, ["dist"], "mfu:+0.02", "+2% MFU"),
    t!("hw_kernels", "Triton / CUDA-ядра", C, 2021, 800000, 90, 4, ["hw_compiler"], "mfu:+0.03", "+3% MFU"),
    t!("hw_flash", "FlashAttention", C, 2022, 1_000_000, 60, 4, ["transformer", "hw_kernels"], "mfu:+0.05", "+5% MFU для Transformer"),
    t!("fp8", "FP8 обучение", C, 2022, 3_000_000, 120, 6, ["mixedprec"], "mfu:+0.02", "Обучение в FP8"),
    t!("hw_optical", "Оптические интерконнекты", C, 2023, 20_000_000, 180, 10, ["hw_nvlink"], "mfu:+0.02", "+2% MFU"),
    t!("hw_nuclear", "Атомная и ВИЭ энергетика для ДЦ", C, 2024, 100_000_000, 365, 20, ["hw_power"], "power:-0.25", "Электричество −25%"),
    t!("hw_fp4", "FP4 / микроскейлинг", C, 2025, 8_000_000, 150, 10, ["fp8"], "infcost:-0.15", "Инференс −15%"),

    // ---------------------------------------------------------------- Архитектуры
    t!("ml", "Машинное обучение", A, 1990, 2000, 20, 1, [], "", "Базовые модели (MLP), тип LLM"),
    t!("nn", "Нейронные сети (backprop)", A, 1986, 5000, 30, 1, ["ml"], "loss:-0.01", "Embedding-модели"),
    t!("ml_trees", "Деревья решений", A, 1990, 4000, 20, 1, ["ml"], "contract:+0.05", "Контракты +5%"),
    t!("ml_bayes", "Байесовские методы", A, 1990, 4000, 20, 1, ["ml"], "contract:+0.05", "Контракты +5%"),
    t!("cnn", "Свёрточные сети", A, 1989, 15000, 45, 2, ["nn"], "", "Архитектура CNN, компьютерное зрение"),
    t!("ml_svm", "Метод опорных векторов (SVM)", A, 1995, 15000, 45, 1, ["ml"], "contract:+0.05;loss:-0.005", "Контракты +5%"),
    t!("lstm", "LSTM", A, 1997, 25000, 60, 2, ["nn"], "", "Архитектура LSTM/RNN"),
    t!("ml_boost", "Градиентный бустинг", A, 2001, 40000, 60, 2, ["ml_trees"], "contract:+0.1", "Контракты +10%"),
    t!("ml_rbm", "Глубокие сети доверия (RBM)", A, 2006, 60000, 60, 2, ["nn"], "loss:-0.01", "Качество +"),
    t!("dl", "Deep Learning", A, 2009, 120000, 90, 3, ["gpgpu", "cnn"], "loss:-0.02", "Научные модели, глубокие сети"),
    t!("ml_relu", "Функция активации ReLU", A, 2010, 40000, 30, 2, ["dl"], "loss:-0.01", "Качество +"),
    t!("ml_dropout", "Dropout", A, 2012, 50000, 30, 2, ["dl"], "loss:-0.01", "Качество +"),
    t!("ml_vae", "Вариационные автоэнкодеры (VAE)", A, 2013, 100000, 60, 3, ["dl"], "loss:-0.005", "Основа латентной диффузии"),
    t!("ml_adam", "Оптимизатор Adam", A, 2014, 60000, 30, 2, ["dl"], "loss:-0.01", "Открывает Adam"),
    t!("ml_attention", "Механизм внимания", A, 2014, 150000, 60, 3, ["lstm"], "loss:-0.01", "Шаг к Transformer"),
    t!("ml_seq2seq", "Seq2Seq", A, 2014, 120000, 60, 3, ["lstm"], "mkt:llm:+0.05", "Спрос на LLM +5%"),
    t!("ml_bn", "Batch Normalization", A, 2015, 80000, 30, 2, ["dl"], "loss:-0.01;mfu:+0.01", "Качество +"),
    t!("ml_resnet", "Остаточные связи (ResNet)", A, 2015, 150000, 60, 3, ["ml_bn", "cnn"], "loss:-0.01;mkt:vision:+0.05", "Глубокие сети, зрение +5%"),
    t!("ml_distill", "Дистилляция знаний", A, 2015, 300000, 60, 3, ["dl"], "infcost:-0.1", "Инференс −10%"),
    t!("ml_layernorm", "LayerNorm / RMSNorm", A, 2016, 80000, 30, 2, ["dl"], "loss:-0.005", "Качество +"),
    t!("ml_pruning", "Прунинг", A, 2016, 300000, 60, 3, ["dl"], "infcost:-0.05", "Инференс −5%"),
    t!("transformer", "Transformer", A, 2017, 800000, 120, 5, ["dl", "ml_attention"], "loss:-0.02", "Архитектура Transformer"),
    t!("ml_adamw", "AdamW", A, 2017, 100000, 30, 2, ["ml_adam"], "loss:-0.005", "Открывает AdamW"),
    t!("moe", "Mixture of Experts", A, 2017, 1_500_000, 150, 6, ["transformer", "dist"], "", "MoE-архитектуры"),
    t!("ml_gnn", "Графовые нейросети", A, 2017, 400000, 90, 4, ["dl"], "mkt:science:+0.1", "Научные модели +10%"),
    t!("ml_nas", "Neural Architecture Search", A, 2017, 1_000_000, 120, 6, ["dl"], "loss:-0.01", "Качество +"),
    t!("ml_sparse", "Разреженные сети", A, 2019, 800000, 90, 4, ["dl"], "infcost:-0.05", "Инференс −5%"),
    t!("ml_scaling", "Законы масштабирования", A, 2020, 1_000_000, 90, 5, ["transformer"], "loss:-0.01", "Качество +"),
    t!("ml_swiglu", "SwiGLU", A, 2020, 200000, 30, 3, ["transformer"], "loss:-0.01", "Качество +"),
    t!("ml_linear_attn", "Линейное внимание", A, 2020, 500000, 90, 4, ["transformer"], "infcost:-0.05", "Инференс −5%"),
    t!("ml_rope", "Позиционные эмбеддинги RoPE", A, 2021, 300000, 45, 3, ["transformer"], "loss:-0.005", "Длинный контекст"),
    t!("ml_chinchilla", "Compute-optimal обучение", A, 2022, 2_000_000, 90, 6, ["ml_scaling"], "loss:-0.01", "Качество +"),
    t!("ml_mup", "μP: перенос гиперпараметров", A, 2022, 2_000_000, 90, 6, ["ml_scaling"], "loss:-0.01", "Качество +"),
    t!("ml_gqa", "Grouped-Query Attention", A, 2023, 400000, 45, 4, ["transformer"], "infcost:-0.1", "Инференс −10%"),
    t!("ssm", "State Space модели (Mamba)", A, 2023, 8_000_000, 180, 10, ["transformer"], "", "Архитектура SSM"),
    t!("ml_dit", "Diffusion Transformer (DiT)", A, 2023, 3_000_000, 120, 8, ["diffusion", "transformer"], "loss:-0.005", "Архитектура DiT"),
    t!("ml_flow", "Flow matching", A, 2023, 3_000_000, 120, 8, ["diffusion"], "loss:-0.01", "Генеративное качество +"),
    t!("ml_longctx", "Контекст 1M токенов", A, 2024, 5_000_000, 150, 10, ["ml_rope"], "mkt:llm:+0.05", "Спрос на LLM +5%"),
    t!("ml_mla", "Multi-head Latent Attention", A, 2024, 3_000_000, 90, 8, ["ml_gqa"], "infcost:-0.15", "Инференс −15%"),
    t!("ml_hybrid", "Гибриды SSM + Attention", A, 2024, 6_000_000, 150, 10, ["ssm"], "loss:-0.01", "Качество +"),
    t!("ml_world", "World models", A, 2025, 20_000_000, 200, 20, ["video"], "mkt:video:+0.1", "Видео +10%"),
    t!("ml_neuro", "Нейросимвольный ИИ", A, 2026, 30_000_000, 240, 25, ["reasoning"], "loss:-0.01", "Качество +"),
    t!("ml_continual", "Непрерывное обучение", A, 2026, 25_000_000, 240, 25, ["ml_longctx"], "loss:-0.01", "Качество +"),
    t!("ml_agi", "Рекурсивное самоулучшение", A, 2030, 1_000_000_000, 720, 200, ["ml_neuro", "ml_continual", "ag_research"], "loss:-0.05;rspeed:+0.5", "Путь к AGI"),

    // ---------------------------------------------------------------- Данные
    t!("data_label", "Разметка данных", D, 1990, 4000, 20, 1, [], "data:+0.02", "Качество данных +"),
    t!("dataeng", "Data Engineering", D, 1995, 20000, 45, 2, ["ml"], "data:+0.02", "Фильтрация данных эффективнее"),
    t!("data_clean", "Очистка и нормализация текста", D, 1995, 15000, 30, 1, ["dataeng"], "data:+0.02", "Качество данных +"),
    t!("data_scrape", "Веб-краулинг", D, 1996, 20000, 45, 2, ["dataeng"], "data:+0.02", "Собственный сбор текста дешевле"),
    t!("data_dedup", "Дедупликация (MinHash)", D, 1998, 40000, 45, 2, ["data_clean"], "data:+0.02", "Качество данных +"),
    t!("data_crowd", "Краудсорсинг разметки", D, 2006, 80000, 60, 2, ["data_label"], "data:+0.02", "Качество данных +"),
    t!("data_curriculum", "Curriculum learning", D, 2009, 100000, 45, 2, ["ml"], "loss:-0.005", "Качество +"),
    t!("data_warehouse", "Data Lake", D, 2010, 300000, 60, 3, ["dataeng"], "data:+0.01", "Качество данных +"),
    t!("data_lang", "Многоязычные корпуса", D, 2010, 200000, 60, 3, ["data_scrape"], "mkt:llm:+0.05", "Спрос на LLM +5%"),
    t!("data_stream", "Потоковая обработка данных", D, 2011, 300000, 60, 3, ["data_warehouse"], "data:+0.01", "Качество данных +"),
    t!("data_aug", "Аугментация данных", D, 2012, 100000, 45, 2, ["dl"], "data:+0.02", "Качество данных +"),
    t!("data_audio", "Аудиокорпуса", D, 2015, 300000, 60, 3, ["data_scrape"], "mkt:speech:+0.05", "Речь +5%"),
    t!("data_code", "Корпуса исходного кода", D, 2015, 300000, 60, 3, ["data_scrape"], "mkt:code:+0.1", "Код +10%"),
    t!("data_privacy", "Дифференциальная приватность", D, 2016, 600000, 90, 4, ["dataeng"], "fine:-0.1", "Штрафы −10%"),
    t!("data_federated", "Федеративное обучение", D, 2017, 800000, 90, 4, ["dl"], "mkt:vision:+0.03", "Зрение +3%"),
    t!("data_selfplay", "Self-play данные", D, 2017, 2_000_000, 120, 6, ["rl"], "loss:-0.005", "Качество +"),
    t!("data_pii", "Удаление персональных данных", D, 2018, 300000, 60, 3, ["dataeng"], "fine:-0.15", "Штрафы −15%"),
    t!("data_quality", "Классификаторы качества данных", D, 2019, 400000, 60, 4, ["data_dedup", "transformer"], "data:+0.04", "Качество данных +"),
    t!("data_toxic", "Фильтрация токсичности", D, 2019, 300000, 60, 3, ["data_quality"], "fine:-0.1", "Штрафы −10%"),
    t!("data_rlhf", "Данные человеческих предпочтений", D, 2020, 2_000_000, 90, 6, ["data_crowd"], "loss:-0.01", "Качество +"),
    t!("data_video", "Видеокорпуса", D, 2021, 5_000_000, 120, 8, ["data_scrape"], "mkt:video:+0.05", "Видео +5%"),
    t!("data_image_text", "Пары изображение–текст", D, 2021, 2_000_000, 90, 6, ["data_scrape"], "mkt:image:+0.05", "Изображения +5%"),
    t!("data_math", "Математические корпуса", D, 2021, 500000, 60, 4, ["data_quality"], "loss:-0.003", "Рассуждения +"),
    t!("synth", "Synthetic Data", D, 2022, 6_000_000, 150, 10, ["rlhf"], "data:+0.02", "Синтетика без деградации"),
    t!("data_mix", "Оптимизация смеси данных", D, 2022, 1_000_000, 90, 6, ["data_quality"], "data:+0.03", "Качество данных +"),
    t!("data_license", "Лицензирование контента", D, 2023, 3_000_000, 90, 6, ["biz_legal"], "fine:-0.3", "Иски −30%"),

    // ---------------------------------------------------------------- Языковые модели
    t!("llm_ir", "Информационный поиск (TF-IDF)", L, 1990, 6000, 25, 1, ["ml"], "contract:+0.05", "Контракты +5%"),
    t!("llm_ngram", "N-граммные языковые модели", L, 1990, 5000, 25, 1, ["ml_bayes"], "mkt:llm:+0.05", "Спрос на LLM +5%"),
    t!("llm_smt", "Статистический машинный перевод", L, 1993, 30000, 90, 2, ["llm_ngram"], "contract:+0.05;mkt:llm:+0.05", "Перевод"),
    t!("llm_rank", "Ранжирование поиска", L, 1998, 50000, 60, 2, ["llm_ir"], "contract:+0.05", "Контракты +5%"),
    t!("llm_w2v", "Word2Vec", L, 2013, 100000, 45, 2, ["nn"], "mkt:embed:+0.1", "Embedding +10%"),
    t!("llm_bpe", "BPE-токенизация", L, 2016, 100000, 30, 2, ["llm_ngram"], "", "Открывает BPE-токенизатор"),
    t!("llm_elmo", "Контекстные эмбеддинги (ELMo)", L, 2018, 300000, 60, 3, ["lstm"], "loss:-0.005", "Качество +"),
    t!("llm_bert", "BERT: предобучение энкодеров", L, 2018, 600000, 90, 4, ["transformer"], "mkt:embed:+0.2", "Embedding +20%"),
    t!("llm_gpt", "Генеративное предобучение (GPT)", L, 2018, 600000, 90, 4, ["transformer"], "mkt:llm:+0.1", "Спрос на LLM +10%"),
    t!("llm_sp", "SentencePiece", L, 2018, 150000, 30, 2, ["llm_bpe"], "", "Открывает SentencePiece"),
    t!("llm_multilingual", "Многоязычные LLM", L, 2019, 1_000_000, 90, 5, ["data_lang", "llm_gpt"], "mkt:llm:+0.05", "Спрос на LLM +5%"),
    t!("llm_fewshot", "In-context learning", L, 2020, 1_000_000, 90, 5, ["llm_gpt", "ml_scaling"], "mkt:llm:+0.1", "Спрос на LLM +10%"),
    t!("llm_rag", "RAG", L, 2020, 1_000_000, 90, 5, ["llm_bert"], "contract:+0.1;mkt:llm:+0.05", "Контракты +10%"),
    t!("rlhf", "RLHF", L, 2020, 2_500_000, 150, 8, ["rl", "transformer"], "mkt:llm:+0.05", "RLHF, alignment"),
    t!("llm_instruct", "Instruction tuning", L, 2021, 1_500_000, 90, 6, ["llm_fewshot"], "mkt:llm:+0.1", "Fine-tuning Instruct"),
    t!("llm_code", "Модели для кода", L, 2021, 2_000_000, 90, 6, ["llm_gpt", "data_code"], "", "Тип модели «Программирование»"),
    t!("llm_chat", "Чат-интерфейсы", L, 2022, 2_000_000, 90, 6, ["llm_instruct"], "mkt:llm:+0.15", "Подписки на чат, спрос +15%"),
    t!("llm_cot", "Chain-of-Thought", L, 2022, 1_000_000, 60, 5, ["llm_fewshot"], "loss:-0.005", "Рассуждения +"),
    t!("llm_constitutional", "Constitutional AI", L, 2022, 2_000_000, 90, 6, ["rlhf"], "fine:-0.2;rep:+3", "Безопасность, репутация +3"),
    t!("llm_dpo", "DPO", L, 2023, 1_000_000, 60, 5, ["rlhf"], "loss:-0.003", "Открывает DPO"),
    t!("llm_tools", "Tool use / function calling", L, 2023, 3_000_000, 90, 8, ["llm_instruct"], "mkt:llm:+0.05", "Спрос на LLM +5%"),
    t!("llm_codeexec", "Исполнение кода при обучении", L, 2023, 4_000_000, 120, 10, ["llm_code"], "mkt:code:+0.1", "Код +10%"),
    t!("llm_spec", "Speculative decoding", L, 2023, 1_000_000, 60, 5, ["inference"], "infcost:-0.1", "Инференс −10%"),
    t!("llm_longmem", "Внешняя память", L, 2024, 5_000_000, 120, 10, ["llm_rag"], "mkt:llm:+0.05", "Спрос на LLM +5%"),
    t!("llm_testtime", "Масштабирование на инференсе", L, 2024, 10_000_000, 150, 15, ["reasoning"], "loss:-0.01", "Качество +"),
    t!("llm_small", "Малые языковые модели", L, 2024, 3_000_000, 90, 8, ["ml_distill"], "mkt:llm:+0.05", "Спрос на LLM +5%"),

    // ---------------------------------------------------------------- Зрение и генерация
    t!("cv_digits", "Распознавание рукописных цифр", V, 1990, 10000, 45, 1, ["cnn"], "contract:+0.1", "Контракты на OCR +10%"),
    t!("cv_feat", "SIFT/HOG признаки", V, 1999, 30000, 60, 2, ["ml"], "mkt:vision:+0.05", "Зрение +5%"),
    t!("cv_face", "Распознавание лиц (Viola–Jones)", V, 2001, 50000, 60, 2, ["cv_feat"], "mkt:vision:+0.1", "Зрение +10%"),
    t!("cv_alexnet", "Глубокие CNN (AlexNet)", V, 2012, 200000, 60, 3, ["dl"], "mkt:vision:+0.15;loss:-0.01", "Зрение +15%"),
    t!("gan", "GAN", V, 2014, 200000, 90, 3, ["dl"], "", "Генерация изображений"),
    t!("cv_detect", "Детекция объектов (R-CNN/YOLO)", V, 2014, 300000, 90, 3, ["cv_alexnet"], "mkt:vision:+0.1", "Зрение +10%"),
    t!("cv_seg", "Сегментация", V, 2015, 300000, 90, 3, ["cv_detect"], "mkt:vision:+0.05", "Зрение +5%"),
    t!("gen_upscale", "Суперразрешение", V, 2016, 400000, 60, 3, ["cnn"], "mkt:image:+0.05", "Изображения +5%"),
    t!("gen_stylegan", "StyleGAN", V, 2019, 800000, 90, 4, ["gan"], "mkt:image:+0.1", "Изображения +10%"),
    t!("diffusion", "Диффузионные модели", V, 2020, 2_000_000, 150, 6, ["gan", "transformer"], "", "Diffusion, генерация аудио"),
    t!("cv_vit", "Vision Transformer", V, 2020, 1_000_000, 90, 5, ["transformer", "cv_alexnet"], "loss:-0.01", "Качество +"),
    t!("cv_3d", "3D-реконструкция (NeRF)", V, 2020, 2_000_000, 120, 6, ["dl"], "mkt:vision:+0.05", "Зрение +5%"),
    t!("multimodal", "Multimodal AI", V, 2021, 5_000_000, 180, 10, ["transformer", "diffusion"], "", "Мультимодальные модели"),
    t!("cv_clip", "CLIP: контрастивное обучение", V, 2021, 2_000_000, 90, 6, ["cv_vit", "data_image_text"], "mkt:multimodal:+0.1", "Мультимодальность +10%"),
    t!("gen_lora", "LoRA-дообучение", V, 2021, 800000, 45, 4, ["transformer"], "mkt:image:+0.05", "Изображения +5%"),
    t!("gen_ldm", "Латентная диффузия", V, 2022, 2_000_000, 90, 6, ["diffusion", "ml_vae"], "infcost:-0.15;mkt:image:+0.1", "Изображения +10%"),
    t!("gen_cfg", "Classifier-free guidance", V, 2022, 1_000_000, 60, 5, ["diffusion"], "loss:-0.005", "Качество генерации +"),
    t!("video", "Video Generation", V, 2023, 25_000_000, 240, 20, ["diffusion", "multimodal"], "", "Генерация видео"),
    t!("cv_sam", "Segment Anything", V, 2023, 3_000_000, 90, 8, ["cv_vit"], "mkt:vision:+0.1", "Зрение +10%"),
    t!("gen_control", "ControlNet", V, 2023, 1_500_000, 60, 5, ["gen_ldm"], "mkt:image:+0.1", "Изображения +10%"),
    t!("gen_consistency", "Consistency models", V, 2023, 3_000_000, 90, 8, ["diffusion"], "infcost:-0.2", "Генерация быстрее"),
    t!("gen_videolong", "Длинное видео (минута+)", V, 2024, 15_000_000, 180, 15, ["video"], "mkt:video:+0.2", "Видео +20%"),
    t!("gen_3d", "Генерация 3D-объектов", V, 2024, 8_000_000, 150, 10, ["gen_ldm", "cv_3d"], "mkt:image:+0.05", "Изображения +5%"),

    // ---------------------------------------------------------------- Речь и аудио
    t!("sp_mfcc", "MFCC-признаки", S, 1990, 5000, 25, 1, ["ml"], "mkt:speech:+0.05", "Речь +5%"),
    t!("ml_hmm", "Скрытые марковские модели", S, 1990, 8000, 40, 1, ["ml_bayes"], "", "Тип «Распознавание речи»"),
    t!("sp_gmm", "GMM-HMM распознавание", S, 1992, 20000, 60, 2, ["ml_hmm", "sp_mfcc"], "mkt:speech:+0.1", "Речь +10%"),
    t!("sp_tts", "Конкатенативный синтез речи", S, 1995, 30000, 60, 2, ["sp_mfcc"], "", "Тип «Генерация аудио»"),
    t!("speech", "Глубокие нейросети для речи", S, 2012, 250000, 100, 3, ["dl", "sp_gmm"], "loss:-0.01", "Качество ASR +"),
    t!("sp_ctc", "CTC", S, 2014, 200000, 60, 3, ["speech", "lstm"], "loss:-0.01", "Качество +"),
    t!("sp_wavenet", "WaveNet", S, 2016, 500000, 90, 4, ["speech", "cnn"], "mkt:audio:+0.15", "Аудио +15%"),
    t!("sp_noise", "Шумоподавление", S, 2017, 200000, 45, 3, ["speech"], "mkt:speech:+0.05", "Речь +5%"),
    t!("sp_diar", "Диаризация дикторов", S, 2018, 300000, 60, 3, ["speech"], "mkt:speech:+0.05", "Речь +5%"),
    t!("sp_e2e", "End-to-end ASR (класс Whisper)", S, 2022, 2_000_000, 90, 6, ["transformer", "sp_ctc"], "mkt:speech:+0.15", "Речь +15%"),
    t!("sp_voiceclone", "Клонирование голоса", S, 2023, 2_000_000, 90, 6, ["sp_wavenet"], "mkt:audio:+0.1", "Аудио +10%"),
    t!("sp_music", "Генерация музыки", S, 2023, 3_000_000, 120, 8, ["diffusion"], "mkt:audio:+0.15", "Аудио +15%"),
    t!("sp_realtime", "Голосовые ассистенты реального времени", S, 2024, 5_000_000, 120, 10, ["sp_e2e", "llm_chat"], "mkt:speech:+0.1;mkt:llm:+0.05", "Речь +10%"),
    t!("sp_translate", "Синхронный перевод речи", S, 2024, 6_000_000, 150, 10, ["sp_e2e"], "mkt:speech:+0.1", "Речь +10%"),

    // ---------------------------------------------------------------- RL и агенты
    t!("rl_td", "Temporal-difference learning", R, 1990, 8000, 40, 1, ["ml"], "contract:+0.03", "Основа RL"),
    t!("rl_q", "Q-learning", R, 1990, 10000, 40, 1, ["rl_td"], "contract:+0.03", "Контракты +3%"),
    t!("rl", "Deep Reinforcement Learning", R, 2013, 300000, 120, 3, ["dl", "rl_q"], "", "RL-дообучение"),
    t!("rl_mcts", "MCTS + нейросети (AlphaGo)", R, 2016, 1_000_000, 120, 6, ["rl"], "rep:+5", "Репутация +5"),
    t!("rl_pg", "Policy gradient (PPO)", R, 2017, 400000, 60, 4, ["rl"], "", "Открывает PPO"),
    t!("rl_offline", "Offline RL", R, 2020, 800000, 90, 4, ["rl"], "loss:-0.003", "Качество +"),
    t!("rl_rlaif", "RLAIF", R, 2022, 1_500_000, 90, 6, ["rlhf"], "loss:-0.005", "Качество +"),
    t!("agents", "AI Agents", R, 2023, 15_000_000, 200, 15, ["rlhf", "llm_tools"], "", "Агентные модели, +SWE-bench"),
    t!("rl_verifier", "Верификаторы (PRM)", R, 2023, 4_000_000, 120, 8, ["rlhf"], "loss:-0.005", "Рассуждения +"),
    t!("reasoning", "Reasoning (RL на рассуждениях)", R, 2024, 40_000_000, 240, 30, ["agents", "synth"], "", "Reasoning-модели"),
    t!("ag_web", "Веб-агенты", R, 2024, 5_000_000, 120, 10, ["agents"], "mkt:llm:+0.05", "Спрос +5%"),
    t!("ag_computer", "Управление компьютером", R, 2024, 8_000_000, 150, 12, ["ag_web"], "mkt:llm:+0.05", "Спрос +5%"),
    t!("ag_swe", "Агенты-программисты", R, 2024, 8_000_000, 150, 12, ["agents", "llm_codeexec"], "mkt:code:+0.2", "Код +20%"),
    t!("ag_multi", "Мультиагентные системы", R, 2025, 10_000_000, 150, 15, ["agents"], "mkt:llm:+0.05", "Спрос +5%"),
    t!("ag_research", "ИИ-исследователь", R, 2026, 50_000_000, 300, 40, ["ag_multi", "reasoning"], "rspeed:+0.25", "Исследования +25%"),
    t!("ag_autolab", "Автономная лаборатория", R, 2028, 200_000_000, 365, 60, ["ag_research", "robotics"], "rspeed:+0.3", "Исследования +30%"),

    // ---------------------------------------------------------------- Инференс и продукты
    t!("prod_api", "API как продукт", I, 2000, 40000, 45, 2, ["biz_sales"], "mkt:all:+0.05", "Спрос +5%"),
    t!("prod_ads", "Рекламная модель", I, 2004, 300000, 60, 3, ["biz_pr"], "mkt:all:+0.03", "Спрос +3%"),
    t!("prod_saas", "SaaS-подписки", I, 2005, 200000, 60, 3, ["prod_api"], "", "Открывает подписки"),
    t!("prod_ab", "A/B-тесты и аналитика", I, 2005, 100000, 45, 2, ["prod_api"], "mkt:all:+0.02", "Спрос +2%"),
    t!("prod_mobile", "Мобильные приложения", I, 2009, 500000, 90, 4, ["prod_saas"], "mkt:all:+0.05", "Спрос +5%"),
    t!("prod_enterprise", "Корпоративные развёртывания", I, 2015, 1_000_000, 90, 5, ["biz_enterprise"], "mkt:all:+0.03", "Корпоративные тарифы"),
    t!("prod_hub", "Хаб открытых моделей", I, 2017, 300000, 60, 3, ["biz_opensource"], "hf:+0.2", "Публикация на Hugging Face"),
    t!("quant", "Quantization (INT8)", I, 2019, 900000, 90, 4, ["mixedprec"], "infcost:-0.1", "INT8 инференс"),
    t!("prod_copilot", "Ассистент программиста", I, 2021, 3_000_000, 90, 8, ["llm_code"], "mkt:code:+0.15", "Код +15%"),
    t!("inf_cdn", "Глобальная сеть инференса", I, 2021, 5_000_000, 150, 10, ["biz_cloud"], "tps:+0.2;mkt:all:+0.03", "Скорость +20%"),
    t!("inference", "Inference Optimization", I, 2022, 4_000_000, 120, 8, ["quant"], "tps:+1.0", "tokens/s ×2"),
    t!("inf_batch", "Continuous batching", I, 2022, 800000, 45, 4, ["transformer"], "infcost:-0.15", "Инференс −15%"),
    t!("inf_kv", "PagedAttention / KV-кэш", I, 2023, 1_000_000, 60, 5, ["inf_batch"], "infcost:-0.1", "Инференс −10%"),
    t!("inf_int4", "4-битная квантизация (GPTQ/AWQ)", I, 2023, 1_000_000, 60, 5, ["quant"], "infcost:-0.05", "Открывает INT4"),
    t!("inf_edge", "Инференс на смартфонах", I, 2023, 2_000_000, 90, 6, ["inf_int4"], "mkt:llm:+0.03", "Спрос +3%"),
    t!("prod_plugins", "Интеграции и плагины", I, 2023, 2_000_000, 90, 6, ["llm_tools"], "mkt:llm:+0.05", "Спрос +5%"),
    t!("prod_finetune", "API дообучения", I, 2023, 2_000_000, 90, 6, ["gen_lora", "prod_api"], "mkt:all:+0.03", "Спрос +3%"),
    t!("prod_search", "ИИ-поиск", I, 2023, 5_000_000, 120, 10, ["llm_rag"], "mkt:llm:+0.1", "Спрос +10%"),
    t!("inf_cache", "Prompt caching", I, 2024, 1_000_000, 45, 5, ["inf_kv"], "infcost:-0.1", "Инференс −10%"),
    t!("prod_avatar", "Цифровые аватары", I, 2024, 4_000_000, 120, 8, ["video", "sp_voiceclone"], "mkt:video:+0.1", "Видео +10%"),

    // ---------------------------------------------------------------- Безопасность
    t!("saf_eval", "Оценка моделей", Z, 1990, 3000, 15, 1, ["ml"], "sec:benchmarks", "Открывает «Бенчмарки»"),
    t!("saf_robust", "Устойчивость к атакам", Z, 2015, 600000, 90, 4, ["dl"], "fine:-0.05", "Штрафы −5%"),
    t!("saf_explain", "Объяснимый ИИ (XAI)", Z, 2016, 400000, 60, 3, ["dl"], "contract:+0.05", "Контракты +5%"),
    t!("saf_interp", "Интерпретируемость", Z, 2017, 1_000_000, 120, 5, ["dl"], "rep:+3;loss:-0.003", "Репутация +3"),
    t!("saf_bias", "Снижение предвзятости", Z, 2018, 500000, 60, 3, ["dl"], "fine:-0.05;rep:+2", "Репутация +2"),
    t!("saf_moderation", "Классификаторы модерации", Z, 2019, 600000, 60, 4, ["data_toxic"], "fine:-0.1", "Штрафы −10%"),
    t!("saf_redteam", "Red teaming", Z, 2020, 800000, 60, 4, ["saf_eval", "transformer"], "fine:-0.15", "Штрафы −15%"),
    t!("saf_watermark", "Водяные знаки контента", Z, 2023, 1_000_000, 60, 5, ["gen_ldm"], "fine:-0.1", "Штрафы −10%"),
    t!("saf_rsp", "Политика ответственного масштабирования", Z, 2023, 2_000_000, 90, 6, ["saf_redteam"], "rep:+5;fine:-0.1", "Репутация +5"),
    t!("saf_audit", "Внешний аудит моделей", Z, 2024, 3_000_000, 90, 6, ["saf_rsp"], "fine:-0.15;valuation:+0.02", "Оценка +2%"),
    t!("saf_oversight", "Scalable oversight", Z, 2025, 20_000_000, 240, 20, ["saf_interp", "rl_verifier"], "loss:-0.005;rep:+5", "Репутация +5"),

    // ---------------------------------------------------------------- Наука и роботы
    t!("rob_control", "Управление роботами", N, 1990, 20000, 60, 2, ["ml"], "contract:+0.05", "Контракты +5%"),
    t!("rob_slam", "SLAM", N, 2002, 100000, 90, 3, ["cv_feat"], "contract:+0.05", "Контракты +5%"),
    t!("sci_genomics", "Геномика", N, 2015, 2_000_000, 120, 6, ["dl"], "mkt:science:+0.1", "Наука +10%"),
    t!("sci_medical", "Медицинская визуализация", N, 2016, 2_000_000, 120, 6, ["cv_alexnet"], "mkt:vision:+0.1", "Зрение +10%"),
    t!("rob_selfdrive", "Автопилот", N, 2016, 20_000_000, 240, 20, ["cv_detect", "rl"], "mkt:vision:+0.15", "Зрение +15%"),
    t!("sci_chem", "Молекулярное моделирование", N, 2018, 3_000_000, 120, 8, ["ml_gnn"], "mkt:science:+0.1", "Наука +10%"),
    t!("rob_sim", "Симуляторы для роботов", N, 2018, 2_000_000, 120, 6, ["rl"], "loss:-0.002", "Качество +"),
    t!("sci_protein", "Предсказание структуры белка", N, 2020, 10_000_000, 180, 15, ["dl", "ml_gnn"], "mkt:science:+0.3;rep:+5", "Наука +30%"),
    t!("sci_fusion", "ИИ для термоядерного синтеза", N, 2022, 15_000_000, 200, 15, ["rl"], "mkt:science:+0.05", "Наука +5%"),
    t!("sci_weather", "Нейросетевой прогноз погоды", N, 2023, 5_000_000, 150, 10, ["transformer"], "mkt:science:+0.1", "Наука +10%"),
    t!("sci_materials", "Открытие материалов", N, 2023, 8_000_000, 150, 10, ["sci_chem"], "mkt:science:+0.1", "Наука +10%"),
    t!("robotics", "Robotics AI", N, 2024, 60_000_000, 300, 40, ["multimodal", "rl"], "", "Модели для роботов"),
    t!("sci_math", "Автоматическое доказательство теорем", N, 2024, 10_000_000, 180, 15, ["reasoning"], "mkt:science:+0.1;loss:-0.003", "Наука +10%"),
    t!("rob_vla", "Vision-Language-Action модели", N, 2024, 30_000_000, 240, 25, ["robotics"], "mkt:science:+0.1", "Наука +10%"),
    t!("rob_humanoid", "Гуманоидные роботы", N, 2026, 200_000_000, 365, 60, ["rob_vla"], "mkt:science:+0.2", "Наука +20%"),
    t!("sci_quantum", "Квантовое машинное обучение", N, 2027, 100_000_000, 365, 40, ["sci_math"], "rspeed:+0.1", "Исследования +10%"),
    t!("sci_bci", "Нейроинтерфейсы", N, 2028, 150_000_000, 365, 40, ["robotics"], "mkt:science:+0.1", "Наука +10%"),
];

pub fn research(id: &str) -> Option<&'static Research> { RESEARCH.iter().find(|r| r.id == id) }

/// Sections always available without research.
pub const BASE_SECTIONS: &[&str] = &["dashboard", "job", "company", "research", "settings"];

/// Human readable list of what a tech unlocks (sections, model types, architectures, options).
pub fn unlock_text(id: &str) -> Vec<String> {
    let mut out = vec![];
    if let Some(r) = research(id) {
        for part in r.fx.split(';').filter(|s| !s.is_empty()) {
            if let Some(s) = part.strip_prefix("sec:") { out.push(format!("Вкладка «{}»", section_name(s))); }
        }
    }
    for t in crate::data::MODEL_TYPES { if t.req == id { out.push(format!("Тип модели «{}»", t.name)); } }
    for a in crate::data::ARCHS { if a.req == id { out.push(format!("Архитектура {}", a.name)); } }
    for (opt, rq) in OPTION_REQS { if *rq == id { out.push(opt.to_string()); } }
    out
}

/// Options in the model constructor gated by techs.
pub const OPTION_REQS: &[(&str, &str)] = &[
    ("Оптимизатор Adam", "ml_adam"), ("Оптимизатор AdamW", "ml_adamw"), ("Токенизатор BPE", "llm_bpe"),
    ("Токенизатор SentencePiece", "llm_sp"), ("Точность FP16/BF16", "mixedprec"), ("Точность FP8", "fp8"),
    ("Квантизация INT8", "quant"), ("Квантизация INT4", "inf_int4"), ("Fine-tuning Instruct", "llm_instruct"),
    ("RLHF", "rlhf"), ("DPO", "llm_dpo"), ("PPO", "rl_pg"), ("RL на рассуждениях", "reasoning"), ("Mixture of Experts", "moe"),
    ("Синтетические данные", "synth"), ("Подписки", "prod_saas"), ("Публикация на Hugging Face", "prod_hub"),
    ("Корпоративные тарифы", "prod_enterprise"), ("Шардинг весов (ZeRO)", "dist"),
];

pub fn section_name(s: &str) -> &'static str {
    match s {
        "finance" => "Финансы", "premises" => "Помещения", "hardware" => "Оборудование", "competitors" => "Конкуренты",
        "events" => "События", "contacts" => "Контакты", "api" => "API и продажи", "models" => "Модели", "datasets" => "Датасеты",
        "exchange" => "Биржа", "datacenters" => "Дата-центры", "benchmarks" => "Бенчмарки", _ => "?",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn tree_is_consistent() {
        let n = RESEARCH.len();
        assert!(n >= 190, "techs {n}");
        let mut ids = std::collections::HashSet::new();
        for r in RESEARCH { assert!(ids.insert(r.id), "duplicate {}", r.id); assert!(TABS.contains(&r.cat), "tab {}", r.cat); }
        for r in RESEARCH { for q in r.req { assert!(research(q).is_some(), "{} requires unknown {}", r.id, q); } }
        for t in crate::data::MODEL_TYPES { assert!(research(t.req).is_some(), "type req {}", t.req); }
        for a in crate::data::ARCHS { assert!(research(a.req).is_some(), "arch req {}", a.req); }
    }
}

/// Aggregated mechanical bonuses of all researched techs.
#[derive(Default, Clone, Debug, Serialize)]
pub struct Bonuses {
    pub n: usize,
    pub loss: f64, pub mfu: f64, pub data: f64, pub infcost: f64, pub rspeed: f64, pub pue: f64, pub power: f64,
    pub job: f64, pub contract: f64, pub hire: f64, pub fine: f64, pub valuation: f64, pub tps: f64, pub hf: f64, pub mkt_all: f64,
    pub mkt: std::collections::BTreeMap<String, f64>,
    pub sections: Vec<String>,
}

impl Bonuses {
    pub fn compute(done: &[String]) -> Bonuses {
        let mut b = Bonuses { n: done.len(), ..Default::default() };
        let mut keep = 1.0; // multiplicative cost reductions
        let mut pw = 1.0;
        let mut fine = 1.0;
        for id in done {
            let Some(r) = research(id) else { continue };
            for part in r.fx.split(';').filter(|s| !s.is_empty()) {
                let mut it = part.split(':');
                let k = it.next().unwrap_or("");
                let a = it.next().unwrap_or("");
                let v = |s: &str| s.parse::<f64>().unwrap_or(0.0);
                match k {
                    "sec" => b.sections.push(a.to_string()),
                    "loss" => b.loss += -v(a),
                    "mfu" => b.mfu += v(a),
                    "data" => b.data += v(a),
                    "infcost" => keep *= 1.0 + v(a),
                    "rspeed" => b.rspeed += v(a),
                    "pue" => b.pue += -v(a),
                    "power" => pw *= 1.0 + v(a),
                    "job" => b.job += v(a),
                    "contract" => b.contract += v(a),
                    "hire" => b.hire += v(a),
                    "fine" => fine *= 1.0 + v(a),
                    "valuation" => b.valuation += v(a),
                    "tps" => b.tps += v(a),
                    "hf" => b.hf += v(a),
                    "mkt" => { let x = v(it.next().unwrap_or("0")); if a == "all" { b.mkt_all += x } else { *b.mkt.entry(a.to_string()).or_insert(0.0) += x } }
                    _ => {}
                }
            }
        }
        b.infcost = (1.0 - keep).clamp(0.0, 0.85);
        b.power = (1.0 - pw).clamp(0.0, 0.6);
        b.fine = (1.0 - fine).clamp(0.0, 0.9);
        b.mfu = b.mfu.min(0.25);
        b.loss = b.loss.min(0.12);
        b.data = b.data.min(0.3);
        b
    }
    pub fn mkt_for(&self, t: &str) -> f64 { 1.0 + self.mkt_all + self.mkt.get(t).copied().unwrap_or(0.0) }
    pub fn has_section(&self, s: &str) -> bool { BASE_SECTIONS.contains(&s) || self.sections.iter().any(|x| x == s) }
}

/// Ordinary jobs the founder can take (id, title, 2024-equivalent yearly salary, required tech, from year).
pub const JOBS: &[(&str, &str, f64, &str, i32)] = &[
    ("support", "Специалист техподдержки", 45_000.0, "", 1990),
    ("teacher", "Преподаватель информатики", 55_000.0, "", 1990),
    ("programmer", "Программист", 95_000.0, "", 1990),
    ("analyst", "Аналитик данных", 90_000.0, "ml", 1990),
    ("quant", "Квант-аналитик в банке", 160_000.0, "ml_svm", 1995),
    ("webdev", "Веб-разработчик", 90_000.0, "", 1996),
    ("search", "Инженер поиска", 150_000.0, "llm_rank", 1999),
    ("ds", "Data Scientist", 135_000.0, "ml_boost", 2008),
    ("mleng", "ML-инженер в бигтехе", 220_000.0, "dl", 2013),
    ("researcher", "Исследователь в ИИ-лаборатории", 320_000.0, "transformer", 2017),
];

/// Contract templates (title, required tech, 2024-equivalent reward, work units, from year).
pub const CONTRACTS: &[(&str, &str, f64, f64, i32)] = &[
    ("Автоматизация отчётов для завода", "", 6_000.0, 15.0, 1990),
    ("Прогноз продаж для сети магазинов", "ml", 12_000.0, 25.0, 1990),
    ("Скоринг кредитных заявок", "ml_trees", 20_000.0, 30.0, 1990),
    ("Распознавание индексов на конвертах (OCR)", "cv_digits", 35_000.0, 40.0, 1990),
    ("Поиск по архиву документов", "llm_ir", 25_000.0, 35.0, 1990),
    ("Голосовое меню для колл-центра", "sp_gmm", 60_000.0, 60.0, 1992),
    ("Перевод технической документации", "llm_smt", 50_000.0, 50.0, 1993),
    ("Спам-фильтр для почтового сервиса", "ml_bayes", 30_000.0, 30.0, 1996),
    ("Рекомендательная система интернет-магазина", "ml_svm", 50_000.0, 45.0, 1998),
    ("Ранжирование поисковой выдачи", "llm_rank", 80_000.0, 50.0, 1999),
    ("Антифрод для платёжной системы", "ml_boost", 90_000.0, 50.0, 2001),
    ("Распознавание лиц для системы доступа", "cv_face", 120_000.0, 60.0, 2002),
    ("Навигация складского робота", "rob_slam", 150_000.0, 70.0, 2003),
    ("Классификация товаров по фото", "cv_alexnet", 200_000.0, 60.0, 2012),
    ("Детекция дефектов на конвейере", "cv_detect", 300_000.0, 70.0, 2014),
    ("Транскрибация звонков", "speech", 250_000.0, 60.0, 2012),
    ("Анализ медицинских снимков", "sci_medical", 600_000.0, 90.0, 2016),
    ("Чат-бот поддержки клиентов", "llm_rag", 400_000.0, 60.0, 2020),
    ("Корпоративный LLM-ассистент", "llm_chat", 1_200_000.0, 90.0, 2022),
    ("Агент для автоматизации бэк-офиса", "agents", 3_000_000.0, 120.0, 2023),
];
