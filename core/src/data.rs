//! Static real-world databases: hardware, premises, research, datasets, benchmarks,
//! roles, exchanges, countries, companies.
//! All compute values are THEORETICAL PEAK, dense (no sparsity), per device, in TFLOPS.
//! Precisions are stored separately and never mixed. `None` = "Нет публичных данных".

use serde::Serialize;

pub const DATA_ACCESSED: &str = "2026-12-07";
const TPU: &str = "https://www.techpowerup.com/gpu-specs/";

#[derive(Serialize, Clone, Copy, PartialEq, Debug)]
#[serde(rename_all = "lowercase")]
pub enum DevKind { Cpu, Gpu, Accel }

#[derive(Serialize, Debug)]
pub struct Device {
    pub id: &'static str,
    pub name: &'static str,
    pub vendor: &'static str,
    pub kind: DevKind,
    pub year: i32,
    pub arch: &'static str,
    pub mem_gb: f64,
    pub bw_gbs: f64,
    pub fp32: Option<f64>,
    pub fp16: Option<f64>,
    pub bf16: Option<f64>,
    pub fp8: Option<f64>,
    pub int8: Option<f64>,
    pub watts: Option<f64>,
    /// Official launch MSRP, USD. None = no official price.
    pub msrp: Option<f64>,
    /// Game-economy price used when no MSRP (flagged as estimate in UI).
    pub game_price: f64,
    /// Cloud price $/device-hour (public list price where given, else game estimate).
    pub rent_hour: f64,
    pub rent_only: bool,
    pub ml_capable: bool,
    pub estimate: bool,
    pub tech: &'static [&'static str],
    pub src: &'static str,
}

macro_rules! dev {
    ($id:expr, $name:expr, $vendor:expr, $kind:ident, $year:expr, $arch:expr,
     mem $mem:expr, bw $bw:expr, fp32 $f32:expr, fp16 $f16:expr, bf16 $b16:expr, fp8 $f8:expr, int8 $i8:expr,
     w $w:expr, msrp $msrp:expr, gp $gp:expr, rent $rent:expr, ro $ro:expr, ml $ml:expr, est $est:expr,
     tech $tech:expr, src $src:expr) => {
        Device { id: $id, name: $name, vendor: $vendor, kind: DevKind::$kind, year: $year, arch: $arch,
            mem_gb: $mem, bw_gbs: $bw, fp32: $f32, fp16: $f16, bf16: $b16, fp8: $f8, int8: $i8,
            watts: $w, msrp: $msrp, game_price: $gp, rent_hour: $rent, rent_only: $ro, ml_capable: $ml,
            estimate: $est, tech: $tech, src: $src }
    };
}

pub static DEVICES: &[Device] = &[
    // ---- CPUs (pre-GPGPU era). Peak FP32 figures are estimates. ----
    dev!("i486dx", "Intel 80486DX-33", "Intel", Cpu, 1990, "i486", mem 0.016, bw 0.13,
        fp32 Some(0.000008), fp16 None, bf16 None, fp8 None, int8 None, w Some(5.0), msrp Some(950.0), gp 950.0,
        rent 0.0, ro false, ml true, est true, tech &["x87 FPU"], src "https://en.wikipedia.org/wiki/I486"),
    dev!("p60", "Intel Pentium 60", "Intel", Cpu, 1993, "P5", mem 0.032, bw 0.5,
        fp32 Some(0.00006), fp16 None, bf16 None, fp8 None, int8 None, w Some(15.0), msrp Some(878.0), gp 878.0,
        rent 0.0, ro false, ml true, est true, tech &["x87 FPU", "Superscalar"], src "https://en.wikipedia.org/wiki/Pentium_(original)"),
    dev!("p2", "Intel Pentium II 300", "Intel", Cpu, 1997, "P6", mem 0.128, bw 0.8,
        fp32 Some(0.0003), fp16 None, bf16 None, fp8 None, int8 None, w Some(43.0), msrp Some(1981.0), gp 1981.0,
        rent 0.0, ro false, ml true, est true, tech &["MMX"], src "https://en.wikipedia.org/wiki/Pentium_II"),
    dev!("p4", "Intel Pentium 4 1.5 GHz", "Intel", Cpu, 2000, "NetBurst", mem 0.512, bw 3.2,
        fp32 Some(0.006), fp16 None, bf16 None, fp8 None, int8 None, w Some(58.0), msrp Some(819.0), gp 819.0,
        rent 0.0, ro false, ml true, est true, tech &["SSE2"], src "https://en.wikipedia.org/wiki/Pentium_4"),
    dev!("c2d", "Intel Core 2 Duo E6600", "Intel", Cpu, 2006, "Core", mem 2.0, bw 8.5,
        fp32 Some(0.0384), fp16 None, bf16 None, fp8 None, int8 None, w Some(65.0), msrp Some(316.0), gp 316.0,
        rent 0.0, ro false, ml true, est true, tech &["SSE3", "SSSE3"], src "https://en.wikipedia.org/wiki/Intel_Core_2"),
    dev!("i7920", "Intel Core i7-920", "Intel", Cpu, 2008, "Nehalem", mem 6.0, bw 25.6,
        fp32 Some(0.085), fp16 None, bf16 None, fp8 None, int8 None, w Some(130.0), msrp Some(284.0), gp 284.0,
        rent 0.0, ro false, ml true, est true, tech &["SSE4.2"], src "https://en.wikipedia.org/wiki/Nehalem_(microarchitecture)"),
    // ---- Consumer GPUs ----
    dev!("gf256", "NVIDIA GeForce 256", "NVIDIA", Gpu, 1999, "Celsius", mem 0.032, bw 2.66,
        fp32 None, fp16 None, bf16 None, fp8 None, int8 None, w Some(13.0), msrp Some(249.0), gp 249.0,
        rent 0.0, ro false, ml false, est false, tech &["Аппаратный T&L (нет программируемых вычислений)"], src TPU),
    dev!("8800gtx", "NVIDIA GeForce 8800 GTX", "NVIDIA", Gpu, 2007, "Tesla (G80)", mem 0.768, bw 86.4,
        fp32 Some(0.3456), fp16 None, bf16 None, fp8 None, int8 None, w Some(155.0), msrp Some(599.0), gp 599.0,
        rent 0.0, ro false, ml true, est false, tech &["CUDA 1.0"], src "https://www.techpowerup.com/gpu-specs/geforce-8800-gtx.c187"),
    dev!("gtx580", "NVIDIA GeForce GTX 580", "NVIDIA", Gpu, 2010, "Fermi", mem 1.5, bw 192.4,
        fp32 Some(1.581), fp16 None, bf16 None, fp8 None, int8 None, w Some(244.0), msrp Some(499.0), gp 499.0,
        rent 0.0, ro false, ml true, est false, tech &["CUDA 2.0"], src "https://www.techpowerup.com/gpu-specs/geforce-gtx-580.c270"),
    dev!("k80", "NVIDIA Tesla K80", "NVIDIA", Accel, 2014, "Kepler", mem 24.0, bw 480.0,
        fp32 Some(8.73), fp16 None, bf16 None, fp8 None, int8 None, w Some(300.0), msrp Some(5000.0), gp 5000.0,
        rent 0.9, ro false, ml true, est false, tech &["CUDA 3.7", "2 GPU на плате"], src "https://www.techpowerup.com/gpu-specs/tesla-k80.c2616"),
    dev!("p100", "NVIDIA Tesla P100 SXM2", "NVIDIA", Accel, 2016, "Pascal", mem 16.0, bw 732.0,
        fp32 Some(10.6), fp16 Some(21.2), bf16 None, fp8 None, int8 None, w Some(300.0), msrp None, gp 6000.0,
        rent 1.46, ro false, ml true, est false, tech &["NVLink 1", "HBM2"], src "https://www.nvidia.com/en-us/data-center/tesla-p100/"),
    dev!("gtx1080ti", "NVIDIA GeForce GTX 1080 Ti", "NVIDIA", Gpu, 2017, "Pascal", mem 11.0, bw 484.0,
        fp32 Some(11.34), fp16 None, bf16 None, fp8 None, int8 None, w Some(250.0), msrp Some(699.0), gp 699.0,
        rent 0.0, ro false, ml true, est false, tech &["CUDA 6.1"], src "https://www.techpowerup.com/gpu-specs/geforce-gtx-1080-ti.c2877"),
    dev!("v100", "NVIDIA Tesla V100 SXM2 32GB", "NVIDIA", Accel, 2017, "Volta", mem 32.0, bw 900.0,
        fp32 Some(15.7), fp16 Some(125.0), bf16 None, fp8 None, int8 None, w Some(300.0), msrp None, gp 10000.0,
        rent 2.48, ro false, ml true, est false, tech &["Tensor Cores gen1", "NVLink 2", "HBM2"],
        src "https://images.nvidia.com/content/technologies/volta/pdf/volta-v100-datasheet-update-us-1165301-r5.pdf"),
    dev!("rtx2080ti", "NVIDIA GeForce RTX 2080 Ti", "NVIDIA", Gpu, 2018, "Turing", mem 11.0, bw 616.0,
        fp32 Some(13.45), fp16 Some(53.8), bf16 None, fp8 None, int8 Some(215.2), w Some(250.0), msrp Some(999.0), gp 999.0,
        rent 0.0, ro false, ml true, est false, tech &["Tensor Cores gen2"], src "https://www.techpowerup.com/gpu-specs/geforce-rtx-2080-ti.c3305"),
    dev!("rtx3090", "NVIDIA GeForce RTX 3090", "NVIDIA", Gpu, 2020, "Ampere", mem 24.0, bw 936.0,
        fp32 Some(35.58), fp16 Some(71.0), bf16 Some(71.0), fp8 None, int8 Some(284.0), w Some(350.0), msrp Some(1499.0), gp 1499.0,
        rent 0.0, ro false, ml true, est false, tech &["Tensor Cores gen3", "NVLink"], src "https://www.techpowerup.com/gpu-specs/geforce-rtx-3090.c3622"),
    dev!("a100", "NVIDIA A100 SXM 80GB", "NVIDIA", Accel, 2020, "Ampere", mem 80.0, bw 2039.0,
        fp32 Some(19.5), fp16 Some(312.0), bf16 Some(312.0), fp8 None, int8 Some(624.0), w Some(400.0), msrp None, gp 15000.0,
        rent 2.0, ro false, ml true, est false, tech &["TF32", "MIG", "NVLink 3", "HBM2e"],
        src "https://www.nvidia.com/content/dam/en-zz/Solutions/Data-Center/a100/pdf/nvidia-a100-datasheet-us-nvidia-1758950-r4-web.pdf"),
    dev!("mi250x", "AMD Instinct MI250X", "AMD", Accel, 2021, "CDNA 2", mem 128.0, bw 3277.0,
        fp32 Some(47.9), fp16 Some(383.0), bf16 Some(383.0), fp8 None, int8 Some(383.0), w Some(560.0), msrp None, gp 12000.0,
        rent 2.0, ro false, ml true, est false, tech &["Infinity Fabric", "HBM2e", "ROCm"],
        src "https://www.amd.com/en/products/accelerators/instinct/mi200/mi250x.html"),
    dev!("tpuv4", "Google TPU v4", "Google", Accel, 2021, "TPU v4", mem 32.0, bw 1200.0,
        fp32 None, fp16 None, bf16 Some(275.0), fp8 None, int8 Some(275.0), w None, msrp None, gp 0.0,
        rent 3.22, ro true, ml true, est false, tech &["ICI", "Optical Circuit Switch"], src "https://cloud.google.com/tpu/docs/v4"),
    dev!("rtx4090", "NVIDIA GeForce RTX 4090", "NVIDIA", Gpu, 2022, "Ada Lovelace", mem 24.0, bw 1008.0,
        fp32 Some(82.58), fp16 Some(165.2), bf16 Some(165.2), fp8 Some(330.3), int8 Some(660.6), w Some(450.0), msrp Some(1599.0), gp 1599.0,
        rent 0.0, ro false, ml true, est false, tech &["Tensor Cores gen4", "FP8"],
        src "https://images.nvidia.com/aem-dam/Solutions/geforce/ada/nvidia-ada-gpu-architecture.pdf"),
    dev!("h100", "NVIDIA H100 SXM 80GB", "NVIDIA", Accel, 2022, "Hopper", mem 80.0, bw 3350.0,
        fp32 Some(67.0), fp16 Some(989.0), bf16 Some(989.0), fp8 Some(1979.0), int8 Some(1979.0), w Some(700.0), msrp None, gp 30000.0,
        rent 3.0, ro false, ml true, est false, tech &["Transformer Engine", "FP8", "NVLink 4", "HBM3"],
        src "https://www.nvidia.com/en-us/data-center/h100/"),
    dev!("trn1", "AWS Trainium", "Amazon", Accel, 2022, "Trainium", mem 32.0, bw 820.0,
        fp32 Some(47.5), fp16 Some(190.0), bf16 Some(190.0), fp8 Some(190.0), int8 None, w None, msrp None, gp 0.0,
        rent 1.34, ro true, ml true, est false, tech &["NeuronLink"], src "https://aws.amazon.com/ai/machine-learning/trainium/"),
    dev!("mi300x", "AMD Instinct MI300X", "AMD", Accel, 2023, "CDNA 3", mem 192.0, bw 5300.0,
        fp32 Some(163.4), fp16 Some(1307.4), bf16 Some(1307.4), fp8 Some(2614.9), int8 Some(2614.9), w Some(750.0), msrp None, gp 18000.0,
        rent 2.5, ro false, ml true, est false, tech &["HBM3", "ROCm", "FP8"],
        src "https://www.amd.com/en/products/accelerators/instinct/mi300/mi300x.html"),
    dev!("tpuv5p", "Google TPU v5p", "Google", Accel, 2023, "TPU v5p", mem 95.0, bw 2765.0,
        fp32 None, fp16 None, bf16 Some(459.0), fp8 None, int8 Some(918.0), w None, msrp None, gp 0.0,
        rent 4.2, ro true, ml true, est false, tech &["ICI 3D torus"], src "https://cloud.google.com/tpu/docs/v5p"),
    dev!("h200", "NVIDIA H200 SXM 141GB", "NVIDIA", Accel, 2024, "Hopper", mem 141.0, bw 4800.0,
        fp32 Some(67.0), fp16 Some(989.0), bf16 Some(989.0), fp8 Some(1979.0), int8 Some(1979.0), w Some(700.0), msrp None, gp 35000.0,
        rent 3.6, ro false, ml true, est false, tech &["Transformer Engine", "FP8", "HBM3e"],
        src "https://www.nvidia.com/en-us/data-center/h200/"),
    dev!("mi325x", "AMD Instinct MI325X", "AMD", Accel, 2024, "CDNA 3", mem 256.0, bw 6000.0,
        fp32 Some(163.4), fp16 Some(1307.4), bf16 Some(1307.4), fp8 Some(2614.9), int8 Some(2614.9), w Some(1000.0), msrp None, gp 22000.0,
        rent 3.0, ro false, ml true, est false, tech &["HBM3e", "ROCm", "FP8"],
        src "https://www.amd.com/en/products/accelerators/instinct/mi300/mi325x.html"),
    dev!("gaudi3", "Intel Gaudi 3", "Intel", Accel, 2024, "Gaudi", mem 128.0, bw 3700.0,
        fp32 None, fp16 Some(1835.0), bf16 Some(1835.0), fp8 Some(1835.0), int8 None, w Some(900.0), msrp None, gp 15000.0,
        rent 2.2, ro false, ml true, est false, tech &["Ethernet RoCE", "HBM2e"],
        src "https://www.intel.com/content/www/us/en/products/details/processors/ai-accelerators/gaudi.html"),
    dev!("trn2", "AWS Trainium2", "Amazon", Accel, 2024, "Trainium2", mem 96.0, bw 2900.0,
        fp32 Some(181.0), fp16 Some(667.0), bf16 Some(667.0), fp8 Some(1299.0), int8 None, w None, msrp None, gp 0.0,
        rent 2.5, ro true, ml true, est false, tech &["NeuronLink v3"], src "https://aws.amazon.com/ai/machine-learning/trainium/"),
    dev!("b200", "NVIDIA B200 (HGX)", "NVIDIA", Accel, 2025, "Blackwell", mem 180.0, bw 7700.0,
        fp32 None, fp16 Some(2250.0), bf16 Some(2250.0), fp8 Some(4500.0), int8 Some(4500.0), w Some(1000.0), msrp None, gp 45000.0,
        rent 5.5, ro false, ml true, est false, tech &["Transformer Engine 2", "FP4", "NVLink 5", "HBM3e"],
        src "https://www.nvidia.com/en-us/data-center/hgx/"),
    dev!("gb200", "NVIDIA GB200 (1 GPU в NVL72)", "NVIDIA", Accel, 2025, "Grace Blackwell", mem 186.0, bw 8000.0,
        fp32 None, fp16 Some(2500.0), bf16 Some(2500.0), fp8 Some(5000.0), int8 Some(5000.0), w Some(1200.0), msrp None, gp 60000.0,
        rent 6.5, ro false, ml true, est false, tech &["NVL72", "Только жидкостное охлаждение", "HBM3e"],
        src "https://www.nvidia.com/en-us/data-center/gb200-nvl72/"),
];

impl Device {
    /// Peak TFLOPS at precision, falling back to the next wider supported precision.
    /// Returns (tflops, precision actually used).
    pub fn peak_at(&self, prec: &str) -> (f64, &'static str) {
        if !self.ml_capable { return (0.0, "none"); }
        let order: &[&'static str] = match prec {
            "fp8" => &["fp8", "bf16", "fp16", "fp32"],
            "bf16" => &["bf16", "fp16", "fp32"],
            "fp16" => &["fp16", "bf16", "fp32"],
            _ => &["fp32"],
        };
        for k in order {
            let v = match *k { "fp8" => self.fp8, "bf16" => self.bf16, "fp16" => self.fp16, _ => self.fp32 };
            if let Some(t) = v { return (t, k); }
        }
        (0.0, "none")
    }
    pub fn price(&self) -> f64 { self.msrp.unwrap_or(self.game_price) }
    pub fn power_w(&self) -> f64 { self.watts.unwrap_or(500.0) }
    pub fn rent(&self) -> f64 { if self.rent_hour > 0.0 { self.rent_hour } else { (self.price() / 9000.0).max(0.05) } }
}

pub fn device(id: &str) -> Option<&'static Device> { DEVICES.iter().find(|d| d.id == id) }

#[derive(Serialize)]
pub struct Server { pub id: &'static str, pub name: &'static str, pub slots: u32, pub year: i32, pub cost: f64,
    pub watts: f64, pub liquid: bool, pub src: &'static str }

pub static SERVERS: &[Server] = &[
    Server { id: "ws", name: "Рабочая станция (tower)", slots: 1, year: 1990, cost: 600.0, watts: 150.0, liquid: false, src: "—" },
    Server { id: "srv2", name: "2U сервер, 4 GPU (воздух)", slots: 4, year: 2008, cost: 9000.0, watts: 600.0, liquid: false, src: "—" },
    Server { id: "dgx1", name: "DGX-1 класс, 8 GPU (воздух)", slots: 8, year: 2016, cost: 40000.0, watts: 1500.0, liquid: false, src: "https://www.nvidia.com/en-us/data-center/dgx-1/" },
    Server { id: "hgx", name: "HGX 8-GPU (воздух)", slots: 8, year: 2020, cost: 60000.0, watts: 2500.0, liquid: false, src: "https://www.nvidia.com/en-us/data-center/hgx/" },
    Server { id: "hgxl", name: "HGX 8-GPU (жидкостное охлаждение)", slots: 8, year: 2023, cost: 90000.0, watts: 2000.0, liquid: true, src: "https://www.nvidia.com/en-us/data-center/hgx/" },
    Server { id: "nvl72", name: "NVL72 стойка (72 GPU, жидк.)", slots: 72, year: 2025, cost: 1_200_000.0, watts: 15000.0, liquid: true, src: "https://www.nvidia.com/en-us/data-center/gb200-nvl72/" },
];
pub fn server(id: &str) -> Option<&'static Server> { SERVERS.iter().find(|s| s.id == id) }

#[derive(Serialize)]
pub struct Premise { pub id: &'static str, pub name: &'static str, pub area_m2: f64, pub max_staff: u32,
    pub max_servers: u32, pub rent_month: f64, pub buy: f64, pub power_kw: f64, pub pue: f64 }

pub static PREMISES: &[Premise] = &[
    Premise { id: "garage", name: "Гараж", area_m2: 30.0, max_staff: 3, max_servers: 4, rent_month: 0.0, buy: 0.0, power_kw: 3.0, pue: 1.1 },
    Premise { id: "smalloffice", name: "Маленький офис", area_m2: 80.0, max_staff: 12, max_servers: 8, rent_month: 2500.0, buy: 15000.0, power_kw: 15.0, pue: 1.3 },
    Premise { id: "lab", name: "Собственная лаборатория", area_m2: 200.0, max_staff: 25, max_servers: 16, rent_month: 7000.0, buy: 60000.0, power_kw: 60.0, pue: 1.5 },
    Premise { id: "serverroom", name: "Небольшая серверная", area_m2: 120.0, max_staff: 30, max_servers: 40, rent_month: 12000.0, buy: 250000.0, power_kw: 250.0, pue: 1.6 },
    Premise { id: "bigoffice", name: "Большой офис", area_m2: 1500.0, max_staff: 250, max_servers: 60, rent_month: 60000.0, buy: 1_500_000.0, power_kw: 400.0, pue: 1.5 },
    Premise { id: "research", name: "Исследовательский центр", area_m2: 5000.0, max_staff: 800, max_servers: 200, rent_month: 220000.0, buy: 8_000_000.0, power_kw: 2000.0, pue: 1.4 },
    Premise { id: "dc", name: "Собственный дата-центр", area_m2: 20000.0, max_staff: 1500, max_servers: 2500, rent_month: 600000.0, buy: 80_000_000.0, power_kw: 20000.0, pue: 1.3 },
    Premise { id: "multidc", name: "Несколько дата-центров", area_m2: 100000.0, max_staff: 5000, max_servers: 20000, rent_month: 3_000_000.0, buy: 600_000_000.0, power_kw: 150000.0, pue: 1.25 },
    Premise { id: "intl", name: "Международная инфраструктура", area_m2: 400000.0, max_staff: 20000, max_servers: 80000, rent_month: 12_000_000.0, buy: 3_000_000_000.0, power_kw: 600000.0, pue: 1.2 },
    Premise { id: "global", name: "Глобальная корпорация", area_m2: 1_500_000.0, max_staff: 100000, max_servers: 300000, rent_month: 50_000_000.0, buy: 15_000_000_000.0, power_kw: 2_500_000.0, pue: 1.15 },
];

#[derive(Serialize)]
pub struct Research { pub id: &'static str, pub name: &'static str, pub cat: &'static str, pub year: i32,
    pub cost: f64, pub days: u32, pub staff: u32, pub req: &'static [&'static str], pub effect: &'static str }

pub static RESEARCH: &[Research] = &[
    Research { id: "ml", name: "Машинное обучение", cat: "Машинное обучение", year: 1990, cost: 2000.0, days: 30, staff: 1, req: &[], effect: "MLP, базовое обучение" },
    Research { id: "nn", name: "Neural Networks (backprop)", cat: "Neural Networks", year: 1986, cost: 5000.0, days: 45, staff: 1, req: &["ml"], effect: "Embedding-модели, +5% эффективности" },
    Research { id: "cnn", name: "Свёрточные сети", cat: "Computer Vision", year: 1989, cost: 15000.0, days: 60, staff: 2, req: &["nn"], effect: "CNN, компьютерное зрение" },
    Research { id: "dataeng", name: "Data Engineering", cat: "Data Engineering", year: 1995, cost: 20000.0, days: 45, staff: 2, req: &["ml"], effect: "+10% эффективного качества данных" },
    Research { id: "lstm", name: "LSTM", cat: "Neural Networks", year: 1997, cost: 25000.0, days: 60, staff: 2, req: &["nn"], effect: "LSTM/RNN" },
    Research { id: "gpgpu", name: "GPU-вычисления (CUDA)", cat: "GPU Optimization", year: 2007, cost: 50000.0, days: 60, staff: 2, req: &["nn"], effect: "MFU +5%" },
    Research { id: "dl", name: "Deep Learning", cat: "Deep Learning", year: 2009, cost: 120000.0, days: 90, staff: 3, req: &["gpgpu", "cnn"], effect: "Научные модели, +10% эффективности" },
    Research { id: "dist", name: "Distributed Training", cat: "Distributed Training", year: 2012, cost: 300000.0, days: 120, staff: 4, req: &["dl"], effect: "Шардинг (ZeRO/FSDP), >8 устройств без штрафа" },
    Research { id: "speech", name: "Speech Models", cat: "Speech Models", year: 2012, cost: 250000.0, days: 100, staff: 3, req: &["dl"], effect: "ASR модели" },
    Research { id: "rl", name: "Reinforcement Learning", cat: "Reinforcement Learning", year: 2013, cost: 300000.0, days: 120, staff: 3, req: &["dl"], effect: "RL-дообучение" },
    Research { id: "gan", name: "GAN", cat: "Image Generation", year: 2014, cost: 200000.0, days: 90, staff: 3, req: &["dl"], effect: "Генерация изображений" },
    Research { id: "transformer", name: "Transformer Architecture", cat: "Transformer Architecture", year: 2017, cost: 800000.0, days: 120, staff: 5, req: &["dl", "lstm"], effect: "Transformer, модели кода" },
    Research { id: "mixedprec", name: "Смешанная точность", cat: "GPU Optimization", year: 2017, cost: 400000.0, days: 60, staff: 3, req: &["gpgpu"], effect: "FP16/BF16 обучение" },
    Research { id: "moe", name: "Mixture of Experts", cat: "Mixture of Experts", year: 2017, cost: 1_500_000.0, days: 150, staff: 6, req: &["transformer", "dist"], effect: "MoE" },
    Research { id: "quant", name: "Quantization", cat: "Quantization", year: 2019, cost: 900000.0, days: 90, staff: 4, req: &["mixedprec"], effect: "INT8/INT4 инференс −50% стоимости" },
    Research { id: "rlhf", name: "RLHF / Preference Optimization", cat: "Reinforcement Learning", year: 2020, cost: 2_500_000.0, days: 150, staff: 8, req: &["rl", "transformer"], effect: "RLHF/DPO, Alignment" },
    Research { id: "diffusion", name: "Диффузионные модели", cat: "Image Generation", year: 2020, cost: 2_000_000.0, days: 150, staff: 6, req: &["gan", "transformer"], effect: "Diffusion, генерация аудио" },
    Research { id: "multimodal", name: "Multimodal AI", cat: "Multimodal AI", year: 2021, cost: 5_000_000.0, days: 180, staff: 10, req: &["transformer", "diffusion"], effect: "Мультимодальность, DiT" },
    Research { id: "fp8", name: "FP8 обучение", cat: "GPU Optimization", year: 2022, cost: 3_000_000.0, days: 120, staff: 6, req: &["mixedprec"], effect: "FP8 обучение" },
    Research { id: "inference", name: "Inference Optimization", cat: "Inference Optimization", year: 2022, cost: 4_000_000.0, days: 120, staff: 8, req: &["quant"], effect: "tokens/s ×2" },
    Research { id: "synth", name: "Synthetic Data", cat: "Synthetic Data", year: 2022, cost: 6_000_000.0, days: 150, staff: 10, req: &["rlhf"], effect: "Синтетика без деградации" },
    Research { id: "video", name: "Video Generation", cat: "Video Generation", year: 2023, cost: 25_000_000.0, days: 240, staff: 20, req: &["diffusion", "multimodal"], effect: "Генерация видео" },
    Research { id: "ssm", name: "New Memory Architectures (SSM)", cat: "New Memory Architectures", year: 2023, cost: 8_000_000.0, days: 180, staff: 10, req: &["transformer"], effect: "Mamba/SSM" },
    Research { id: "agents", name: "AI Agents", cat: "AI Agents", year: 2023, cost: 15_000_000.0, days: 200, staff: 15, req: &["rlhf"], effect: "+SWE-bench" },
    Research { id: "reasoning", name: "Reasoning (RL на рассуждениях)", cat: "Reinforcement Learning", year: 2024, cost: 40_000_000.0, days: 240, staff: 30, req: &["agents", "synth"], effect: "+GPQA/MATH" },
    Research { id: "robotics", name: "Robotics AI", cat: "Robotics AI", year: 2024, cost: 60_000_000.0, days: 300, staff: 40, req: &["multimodal", "rl"], effect: "Модели для роботов" },
];
pub fn research(id: &str) -> Option<&'static Research> { RESEARCH.iter().find(|r| r.id == id) }

#[derive(Serialize)]
pub struct Arch { pub id: &'static str, pub name: &'static str, pub req: &'static str, pub types: &'static [&'static str], pub eff: f64 }
pub static ARCHS: &[Arch] = &[
    Arch { id: "mlp", name: "MLP", req: "ml", types: &["llm", "vision", "speech", "science", "embed"], eff: 0.35 },
    Arch { id: "cnn", name: "CNN", req: "cnn", types: &["vision", "speech", "image", "science"], eff: 0.6 },
    Arch { id: "lstm", name: "LSTM / RNN", req: "lstm", types: &["llm", "speech", "code", "embed"], eff: 0.55 },
    Arch { id: "gan", name: "GAN", req: "gan", types: &["image"], eff: 0.6 },
    Arch { id: "transformer", name: "Transformer (decoder)", req: "transformer", types: &["llm", "code", "embed", "speech", "vision", "science", "multimodal"], eff: 1.0 },
    Arch { id: "moe", name: "Transformer MoE", req: "moe", types: &["llm", "code", "multimodal"], eff: 1.08 },
    Arch { id: "diffusion", name: "Diffusion U-Net", req: "diffusion", types: &["image", "video", "audio"], eff: 0.9 },
    Arch { id: "dit", name: "Diffusion Transformer (DiT)", req: "multimodal", types: &["image", "video", "audio"], eff: 1.05 },
    Arch { id: "ssm", name: "State Space (Mamba)", req: "ssm", types: &["llm", "code", "audio"], eff: 0.97 },
];
pub fn arch(id: &str) -> Option<&'static Arch> { ARCHS.iter().find(|a| a.id == id) }

#[derive(Serialize)]
pub struct ModelType { pub id: &'static str, pub name: &'static str, pub req: &'static str }
pub static MODEL_TYPES: &[ModelType] = &[
    ModelType { id: "llm", name: "LLM (языковая)", req: "ml" },
    ModelType { id: "image", name: "Генерация изображений", req: "gan" },
    ModelType { id: "video", name: "Генерация видео", req: "video" },
    ModelType { id: "audio", name: "Генерация аудио", req: "diffusion" },
    ModelType { id: "speech", name: "Распознавание речи", req: "speech" },
    ModelType { id: "vision", name: "Компьютерное зрение", req: "cnn" },
    ModelType { id: "multimodal", name: "Мультимодальная", req: "multimodal" },
    ModelType { id: "code", name: "Программирование", req: "transformer" },
    ModelType { id: "embed", name: "Embedding", req: "nn" },
    ModelType { id: "science", name: "Научная", req: "dl" },
];

#[derive(Serialize)]
pub struct Dataset { pub id: &'static str, pub name: &'static str, pub site: &'static str, pub kind: &'static str,
    pub year: i32, pub size_tb: f64, pub tokens_b: f64, pub items: f64, pub format: &'static str, pub langs: &'static str,
    pub quality: f64, pub cost: f64, pub license: &'static str, pub limits: &'static str, pub commercial_ok: bool }

pub static DATASETS: &[Dataset] = &[
    Dataset { id: "wiki", name: "Wikipedia (дамп)", site: "https://dumps.wikimedia.org/", kind: "text", year: 2001, size_tb: 0.1, tokens_b: 4.0, items: 0.0, format: "XML/Wikitext", langs: "300+", quality: 0.9, cost: 0.0, license: "CC BY-SA 4.0", limits: "Атрибуция, ShareAlike", commercial_ok: true },
    Dataset { id: "cc", name: "Common Crawl", site: "https://commoncrawl.org/", kind: "text", year: 2008, size_tb: 400.0, tokens_b: 50000.0, items: 0.0, format: "WARC/WET", langs: "Многоязычный", quality: 0.3, cost: 0.0, license: "Common Crawl ToU", limits: "Авторские права исходных сайтов", commercial_ok: true },
    Dataset { id: "github", name: "GitHub (публичный код)", site: "https://github.com/", kind: "code", year: 2008, size_tb: 3.0, tokens_b: 800.0, items: 0.0, format: "Исходный код", langs: "300+ ЯП", quality: 0.65, cost: 0.0, license: "Разные (MIT/GPL/...)", limits: "Учитывать лицензии репозиториев", commercial_ok: true },
    Dataset { id: "imagenet", name: "ImageNet", site: "https://www.image-net.org/", kind: "image", year: 2009, size_tb: 0.15, tokens_b: 0.0, items: 14e6, format: "JPEG", langs: "EN метки", quality: 0.85, cost: 0.0, license: "Некоммерческие исследования", limits: "Коммерческое использование запрещено", commercial_ok: false },
    Dataset { id: "coco", name: "COCO", site: "https://cocodataset.org/", kind: "image", year: 2014, size_tb: 0.025, tokens_b: 0.0, items: 330e3, format: "JPEG+JSON", langs: "EN", quality: 0.9, cost: 0.0, license: "CC BY 4.0 (аннотации)", limits: "Изображения — лицензии Flickr", commercial_ok: true },
    Dataset { id: "librispeech", name: "LibriSpeech", site: "https://www.openslr.org/12", kind: "audio", year: 2015, size_tb: 0.06, tokens_b: 0.0, items: 1000.0, format: "FLAC (часы)", langs: "EN", quality: 0.85, cost: 0.0, license: "CC BY 4.0", limits: "Атрибуция", commercial_ok: true },
    Dataset { id: "openimages", name: "Open Images", site: "https://storage.googleapis.com/openimages/web/index.html", kind: "image", year: 2016, size_tb: 0.56, tokens_b: 0.0, items: 9e6, format: "JPEG", langs: "EN", quality: 0.75, cost: 0.0, license: "CC BY 4.0 (аннотации)", limits: "Изображения — CC BY 2.0", commercial_ok: true },
    Dataset { id: "commonvoice", name: "Mozilla Common Voice", site: "https://commonvoice.mozilla.org/", kind: "audio", year: 2017, size_tb: 0.4, tokens_b: 0.0, items: 30000.0, format: "MP3 (часы)", langs: "100+", quality: 0.7, cost: 0.0, license: "CC0", limits: "Нет", commercial_ok: true },
    Dataset { id: "pile", name: "The Pile", site: "https://pile.eleuther.ai/", kind: "text", year: 2020, size_tb: 0.825, tokens_b: 300.0, items: 0.0, format: "JSONL", langs: "EN", quality: 0.75, cost: 0.0, license: "Смешанная", limits: "Есть материалы под авторским правом", commercial_ok: true },
    Dataset { id: "hf", name: "Hugging Face Hub (сборные)", site: "https://huggingface.co/datasets", kind: "text", year: 2020, size_tb: 50.0, tokens_b: 5000.0, items: 0.0, format: "Parquet", langs: "Многоязычный", quality: 0.6, cost: 0.0, license: "Разные", limits: "По карточке датасета", commercial_ok: true },
    Dataset { id: "laion", name: "LAION-5B", site: "https://laion.ai/", kind: "image", year: 2022, size_tb: 240.0, tokens_b: 0.0, items: 5.85e9, format: "URL+текст", langs: "Многоязычный", quality: 0.4, cost: 0.0, license: "CC BY 4.0 (метаданные)", limits: "Изображения под авторским правом", commercial_ok: true },
    Dataset { id: "redpajama", name: "RedPajama-V2", site: "https://huggingface.co/datasets/togethercomputer/RedPajama-Data-V2", kind: "text", year: 2023, size_tb: 270.0, tokens_b: 30000.0, items: 0.0, format: "JSONL", langs: "EN/DE/FR/ES/IT", quality: 0.55, cost: 0.0, license: "Common Crawl ToU", limits: "Как у Common Crawl", commercial_ok: true },
    Dataset { id: "fineweb", name: "FineWeb", site: "https://huggingface.co/datasets/HuggingFaceFW/fineweb", kind: "text", year: 2024, size_tb: 45.0, tokens_b: 15000.0, items: 0.0, format: "Parquet", langs: "EN", quality: 0.8, cost: 0.0, license: "ODC-By 1.0", limits: "Common Crawl ToU", commercial_ok: true },
    Dataset { id: "licensed", name: "Лицензированный корпус книг/новостей", site: "—", kind: "text", year: 1990, size_tb: 2.0, tokens_b: 400.0, items: 0.0, format: "Текст", langs: "Многоязычный", quality: 0.95, cost: 2_000_000.0, license: "Коммерческая (игровой контракт)", limits: "Игровой контракт", commercial_ok: true },
];
pub fn dataset(id: &str) -> Option<&'static Dataset> { DATASETS.iter().find(|d| d.id == id) }

#[derive(Serialize)]
pub struct Benchmark { pub id: &'static str, pub name: &'static str, pub year: i32, pub types: &'static [&'static str],
    pub floor: f64, pub ceil: f64, pub lower_better: bool, pub skill: &'static str, pub difficulty: f64 }

pub static BENCHMARKS: &[Benchmark] = &[
    Benchmark { id: "mmlu", name: "MMLU", year: 2020, types: &["llm", "multimodal", "code"], floor: 25.0, ceil: 92.0, lower_better: false, skill: "know", difficulty: 0.45 },
    Benchmark { id: "mmlupro", name: "MMLU-Pro", year: 2024, types: &["llm", "multimodal"], floor: 10.0, ceil: 88.0, lower_better: false, skill: "know", difficulty: 0.6 },
    Benchmark { id: "gpqa", name: "GPQA Diamond", year: 2023, types: &["llm", "multimodal"], floor: 25.0, ceil: 90.0, lower_better: false, skill: "reason", difficulty: 0.75 },
    Benchmark { id: "gsm8k", name: "GSM8K", year: 2021, types: &["llm", "multimodal", "code"], floor: 0.0, ceil: 97.0, lower_better: false, skill: "reason", difficulty: 0.45 },
    Benchmark { id: "math", name: "MATH", year: 2021, types: &["llm", "multimodal"], floor: 0.0, ceil: 97.0, lower_better: false, skill: "reason", difficulty: 0.65 },
    Benchmark { id: "humaneval", name: "HumanEval", year: 2021, types: &["llm", "code", "multimodal"], floor: 0.0, ceil: 97.0, lower_better: false, skill: "code", difficulty: 0.5 },
    Benchmark { id: "swebench", name: "SWE-bench Verified", year: 2024, types: &["llm", "code"], floor: 0.0, ceil: 85.0, lower_better: false, skill: "agent", difficulty: 0.8 },
    Benchmark { id: "arc", name: "ARC-Challenge", year: 2018, types: &["llm", "multimodal"], floor: 25.0, ceil: 97.0, lower_better: false, skill: "know", difficulty: 0.4 },
    Benchmark { id: "hellaswag", name: "HellaSwag", year: 2019, types: &["llm", "multimodal"], floor: 25.0, ceil: 96.0, lower_better: false, skill: "know", difficulty: 0.3 },
    Benchmark { id: "bbh", name: "BIG-Bench Hard", year: 2022, types: &["llm", "multimodal"], floor: 0.0, ceil: 94.0, lower_better: false, skill: "reason", difficulty: 0.6 },
    Benchmark { id: "mmmu", name: "MMMU", year: 2023, types: &["multimodal"], floor: 22.0, ceil: 85.0, lower_better: false, skill: "vision", difficulty: 0.65 },
    Benchmark { id: "mathvista", name: "MathVista", year: 2023, types: &["multimodal"], floor: 10.0, ceil: 85.0, lower_better: false, skill: "vision", difficulty: 0.6 },
    Benchmark { id: "imagenet", name: "ImageNet top-1 %", year: 2009, types: &["vision", "multimodal"], floor: 0.1, ceil: 91.0, lower_better: false, skill: "vision", difficulty: 0.35 },
    Benchmark { id: "coco", name: "COCO box mAP", year: 2014, types: &["vision"], floor: 0.0, ceil: 66.0, lower_better: false, skill: "vision", difficulty: 0.45 },
    Benchmark { id: "wer", name: "LibriSpeech WER % (test-clean)", year: 2015, types: &["speech"], floor: 60.0, ceil: 1.4, lower_better: true, skill: "audio", difficulty: 0.35 },
    Benchmark { id: "fid", name: "FID (COCO-30k)", year: 2017, types: &["image", "video"], floor: 150.0, ceil: 6.0, lower_better: true, skill: "vision", difficulty: 0.4 },
];

#[derive(Serialize)]
pub struct Role { pub id: &'static str, pub name: &'static str, pub base_salary_2024: f64, pub skill: &'static str }
pub static ROLES: &[Role] = &[
    Role { id: "mle", name: "ML-инженер", base_salary_2024: 180000.0, skill: "ml" },
    Role { id: "rs", name: "AI Research Scientist", base_salary_2024: 250000.0, skill: "research" },
    Role { id: "de", name: "Data Engineer", base_salary_2024: 150000.0, skill: "data" },
    Role { id: "gpu", name: "GPU Engineer", base_salary_2024: 200000.0, skill: "infra" },
    Role { id: "be", name: "Backend Developer", base_salary_2024: 150000.0, skill: "product" },
    Role { id: "devops", name: "DevOps", base_salary_2024: 145000.0, skill: "infra" },
    Role { id: "pm", name: "Product Manager", base_salary_2024: 170000.0, skill: "product" },
    Role { id: "design", name: "Дизайнер", base_salary_2024: 120000.0, skill: "product" },
    Role { id: "mkt", name: "Маркетолог", base_salary_2024: 110000.0, skill: "sales" },
    Role { id: "fin", name: "Финансист", base_salary_2024: 140000.0, skill: "finance" },
    Role { id: "law", name: "Юрист", base_salary_2024: 180000.0, skill: "legal" },
    Role { id: "mgr", name: "Менеджер", base_salary_2024: 160000.0, skill: "mgmt" },
];
pub fn role(id: &str) -> Option<&'static Role> { ROLES.iter().find(|r| r.id == id) }

#[derive(Serialize)]
pub struct Exchange { pub id: &'static str, pub name: &'static str, pub country: &'static str, pub founded: i32, pub fee: f64, pub min_valuation: f64 }
pub static EXCHANGES: &[Exchange] = &[
    Exchange { id: "nasdaq", name: "NASDAQ", country: "США", founded: 1971, fee: 0.07, min_valuation: 50e6 },
    Exchange { id: "nyse", name: "NYSE", country: "США", founded: 1792, fee: 0.065, min_valuation: 200e6 },
    Exchange { id: "lse", name: "London Stock Exchange", country: "Великобритания", founded: 1801, fee: 0.06, min_valuation: 30e6 },
    Exchange { id: "hkex", name: "HKEX", country: "Гонконг", founded: 1891, fee: 0.06, min_valuation: 60e6 },
    Exchange { id: "euronext", name: "Euronext", country: "ЕС", founded: 2000, fee: 0.06, min_valuation: 30e6 },
];

#[derive(Serialize)]
pub struct Country { pub id: &'static str, pub name: &'static str, pub tax: f64, pub power_kwh: f64, pub adult_ok: bool }
/// Corporate tax rates (headline) and approximate industrial electricity price $/kWh (game simplification).
pub static COUNTRIES: &[Country] = &[
    Country { id: "US", name: "США", tax: 0.21, power_kwh: 0.08, adult_ok: true },
    Country { id: "UK", name: "Великобритания", tax: 0.25, power_kwh: 0.18, adult_ok: true },
    Country { id: "DE", name: "Германия", tax: 0.30, power_kwh: 0.20, adult_ok: true },
    Country { id: "FR", name: "Франция", tax: 0.25, power_kwh: 0.12, adult_ok: true },
    Country { id: "CN", name: "Китай", tax: 0.25, power_kwh: 0.08, adult_ok: false },
    Country { id: "JP", name: "Япония", tax: 0.30, power_kwh: 0.17, adult_ok: true },
    Country { id: "KR", name: "Южная Корея", tax: 0.24, power_kwh: 0.10, adult_ok: false },
    Country { id: "CA", name: "Канада", tax: 0.26, power_kwh: 0.07, adult_ok: true },
    Country { id: "RU", name: "Россия", tax: 0.25, power_kwh: 0.06, adult_ok: false },
    Country { id: "IL", name: "Израиль", tax: 0.23, power_kwh: 0.13, adult_ok: true },
    Country { id: "AE", name: "ОАЭ", tax: 0.09, power_kwh: 0.08, adult_ok: false },
    Country { id: "SG", name: "Сингапур", tax: 0.17, power_kwh: 0.20, adult_ok: false },
];
pub fn country(id: &str) -> &'static Country { COUNTRIES.iter().find(|c| c.id == id).unwrap_or(&COUNTRIES[0]) }

/// Real companies. Facts are limited to widely documented ones; anything else is "Нет публичных данных".
/// Images are not bundled offline: `site` points to the official source.
#[derive(Serialize)]
pub struct Company { pub id: &'static str, pub name: &'static str, pub country: &'static str, pub founded: i32,
    pub founders: &'static str, pub focus: &'static str, pub products: &'static str, pub models: &'static str,
    pub hq: &'static str, pub site: &'static str, pub ai_lab: bool,
    /// Public listing (exchange, year) if listed.
    pub listed: Option<(&'static str, i32)>,
    /// Game-only tuning: competitiveness of AI models (0..1) and size class.
    pub strength: f64, pub size: f64 }

pub static COMPANIES: &[Company] = &[
    Company { id: "openai", name: "OpenAI", country: "США", founded: 2015, founders: "Sam Altman, Elon Musk, Greg Brockman, Ilya Sutskever, Wojciech Zaremba, John Schulman и др.", focus: "Крупные языковые и мультимодальные модели", products: "ChatGPT, OpenAI API, DALL·E, Sora", models: "GPT-2, GPT-3, GPT-4, GPT-4o, o1, o3, GPT-5", hq: "Сан-Франциско", site: "https://openai.com/", ai_lab: true, listed: None, strength: 1.0, size: 1.0 },
    Company { id: "anthropic", name: "Anthropic", country: "США", founded: 2021, founders: "Dario Amodei, Daniela Amodei и др.", focus: "Безопасный ИИ, LLM", products: "Claude, Claude API, Claude Code", models: "Claude 1–3, Claude 3.5, Claude 4 и новее", hq: "Сан-Франциско", site: "https://www.anthropic.com/", ai_lab: true, listed: None, strength: 0.98, size: 0.8 },
    Company { id: "deepmind", name: "Google DeepMind", country: "Великобритания", founded: 2010, founders: "Demis Hassabis, Shane Legg, Mustafa Suleyman", focus: "Фундаментальные исследования ИИ", products: "Gemini, AlphaFold, AlphaGo", models: "AlphaGo, AlphaFold 2, Gemini", hq: "Лондон", site: "https://deepmind.google/", ai_lab: true, listed: None, strength: 0.98, size: 0.9 },
    Company { id: "google", name: "Google", country: "США", founded: 1998, founders: "Larry Page, Sergey Brin", focus: "Поиск, облако, ИИ", products: "Google Search, Google Cloud, TPU", models: "BERT, T5, PaLM, Gemma", hq: "Маунтин-Вью", site: "https://about.google/", ai_lab: true, listed: Some(("NASDAQ", 2004)), strength: 0.95, size: 1.0 },
    Company { id: "meta", name: "Meta AI", country: "США", founded: 2013, founders: "Лаборатория FAIR основана в Meta (Facebook); руководитель-основатель Yann LeCun", focus: "Открытые модели, исследования", products: "Llama, PyTorch", models: "LLaMA, Llama 2, Llama 3, Llama 4", hq: "Менло-Парк", site: "https://ai.meta.com/", ai_lab: true, listed: Some(("NASDAQ", 2012)), strength: 0.9, size: 1.0 },
    Company { id: "xai", name: "xAI", country: "США", founded: 2023, founders: "Elon Musk и др.", focus: "LLM", products: "Grok", models: "Grok-1, Grok-2, Grok-3, Grok-4", hq: "Пало-Альто", site: "https://x.ai/", ai_lab: true, listed: None, strength: 0.92, size: 0.7 },
    Company { id: "mistral", name: "Mistral AI", country: "Франция", founded: 2023, founders: "Arthur Mensch, Guillaume Lample, Timothée Lacroix", focus: "Открытые и коммерческие LLM", products: "Le Chat, La Plateforme", models: "Mistral 7B, Mixtral 8x7B, Mistral Large", hq: "Париж", site: "https://mistral.ai/", ai_lab: true, listed: None, strength: 0.82, size: 0.4 },
    Company { id: "cohere", name: "Cohere", country: "Канада", founded: 2019, founders: "Aidan Gomez, Ivan Zhang, Nick Frosst", focus: "Корпоративные LLM", products: "Command, Embed, Rerank", models: "Command R, Command R+", hq: "Торонто", site: "https://cohere.com/", ai_lab: true, listed: None, strength: 0.75, size: 0.35 },
    Company { id: "stability", name: "Stability AI", country: "Великобритания", founded: 2019, founders: "Emad Mostaque", focus: "Генерация изображений", products: "Stable Diffusion", models: "Stable Diffusion 1.x–3.x, SDXL", hq: "Лондон", site: "https://stability.ai/", ai_lab: true, listed: None, strength: 0.7, size: 0.2 },
    Company { id: "nvidia", name: "NVIDIA", country: "США", founded: 1993, founders: "Jensen Huang, Chris Malachowsky, Curtis Priem", focus: "GPU и ускорители", products: "GeForce, Tesla/Data Center GPU, CUDA, DGX", models: "Nemotron, Megatron-LM", hq: "Санта-Клара", site: "https://www.nvidia.com/", ai_lab: false, listed: Some(("NASDAQ", 1999)), strength: 0.7, size: 1.0 },
    Company { id: "amd", name: "AMD", country: "США", founded: 1969, founders: "Jerry Sanders и др.", focus: "CPU, GPU, ускорители", products: "Ryzen, EPYC, Radeon, Instinct, ROCm", models: "Нет публичных данных", hq: "Санта-Клара", site: "https://www.amd.com/", ai_lab: false, listed: Some(("NASDAQ", 1972)), strength: 0.3, size: 0.8 },
    Company { id: "intel", name: "Intel", country: "США", founded: 1968, founders: "Gordon Moore, Robert Noyce", focus: "CPU, ускорители", products: "Core, Xeon, Gaudi", models: "Нет публичных данных", hq: "Санта-Клара", site: "https://www.intel.com/", ai_lab: false, listed: Some(("NASDAQ", 1971)), strength: 0.3, size: 0.8 },
    Company { id: "microsoft", name: "Microsoft", country: "США", founded: 1975, founders: "Bill Gates, Paul Allen", focus: "ПО, облако Azure, ИИ", products: "Azure, Copilot, Windows", models: "Phi, Turing-NLG", hq: "Редмонд", site: "https://www.microsoft.com/", ai_lab: true, listed: Some(("NASDAQ", 1986)), strength: 0.85, size: 1.0 },
    Company { id: "aws", name: "Amazon AWS", country: "США", founded: 2006, founders: "Amazon (Jeff Bezos — основатель Amazon)", focus: "Облачные вычисления", products: "EC2, SageMaker, Bedrock, Trainium", models: "Amazon Titan, Amazon Nova", hq: "Сиэтл", site: "https://aws.amazon.com/", ai_lab: true, listed: Some(("NASDAQ", 1997)), strength: 0.75, size: 1.0 },
    Company { id: "coreweave", name: "CoreWeave", country: "США", founded: 2017, founders: "Michael Intrator, Brian Venturo, Brannin McBee", focus: "GPU-облако", products: "CoreWeave Cloud", models: "Нет публичных данных", hq: "Ливингстон, Нью-Джерси", site: "https://www.coreweave.com/", ai_lab: false, listed: Some(("NASDAQ", 2025)), strength: 0.1, size: 0.5 },
    Company { id: "hf", name: "Hugging Face", country: "США", founded: 2016, founders: "Clément Delangue, Julien Chaumond, Thomas Wolf", focus: "Платформа моделей и датасетов", products: "Hugging Face Hub, Transformers", models: "BLOOM (BigScience), SmolLM, Zephyr", hq: "Нью-Йорк", site: "https://huggingface.co/", ai_lab: true, listed: None, strength: 0.5, size: 0.3 },
    Company { id: "alibaba", name: "Alibaba", country: "Китай", founded: 1999, founders: "Jack Ma и др.", focus: "E-commerce, облако, ИИ", products: "Alibaba Cloud, Tongyi", models: "Qwen, Qwen2, Qwen2.5, Qwen3", hq: "Ханчжоу", site: "https://www.alibabagroup.com/", ai_lab: true, listed: Some(("NYSE", 2014)), strength: 0.86, size: 0.9 },
    Company { id: "baidu", name: "Baidu", country: "Китай", founded: 2000, founders: "Robin Li, Eric Xu", focus: "Поиск, ИИ", products: "Ernie Bot, Apollo", models: "ERNIE", hq: "Пекин", site: "https://www.baidu.com/", ai_lab: true, listed: Some(("NASDAQ", 2005)), strength: 0.72, size: 0.7 },
    Company { id: "tencent", name: "Tencent", country: "Китай", founded: 1998, founders: "Ma Huateng и др.", focus: "Интернет, игры, облако", products: "WeChat, Tencent Cloud, Hunyuan", models: "Hunyuan", hq: "Шэньчжэнь", site: "https://www.tencent.com/", ai_lab: true, listed: Some(("HKEX", 2004)), strength: 0.75, size: 0.9 },
    Company { id: "deepseek", name: "DeepSeek", country: "Китай", founded: 2023, founders: "Liang Wenfeng", focus: "Открытые LLM", products: "DeepSeek Chat, API", models: "DeepSeek-V2, DeepSeek-V3, DeepSeek-R1", hq: "Ханчжоу", site: "https://www.deepseek.com/", ai_lab: true, listed: None, strength: 0.9, size: 0.3 },
    Company { id: "databricks", name: "Databricks", country: "США", founded: 2013, founders: "Ali Ghodsi, Matei Zaharia, Ion Stoica и др.", focus: "Платформа данных и ИИ", products: "Databricks Lakehouse, Mosaic AI", models: "DBRX, Dolly", hq: "Сан-Франциско", site: "https://www.databricks.com/", ai_lab: true, listed: None, strength: 0.6, size: 0.5 },
    Company { id: "scale", name: "Scale AI", country: "США", founded: 2016, founders: "Alexandr Wang, Lucy Guo", focus: "Разметка и данные для ИИ", products: "Scale Data Engine", models: "Нет публичных данных", hq: "Сан-Франциско", site: "https://scale.com/", ai_lab: false, listed: None, strength: 0.2, size: 0.4 },
];
