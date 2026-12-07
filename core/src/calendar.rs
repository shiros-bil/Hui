//! Gregorian calendar helpers (days since 1970-01-01).

pub fn days_from_civil(y: i32, m: u32, d: u32) -> i64 {
    let y = if m <= 2 { y - 1 } else { y } as i64;
    let era = if y >= 0 { y } else { y - 399 } / 400;
    let yoe = y - era * 400;
    let m = m as i64;
    let doy = (153 * (if m > 2 { m - 3 } else { m + 9 }) + 2) / 5 + d as i64 - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146097 + doe - 719468
}

pub fn civil_from_days(z: i64) -> (i32, u32, u32) {
    let z = z + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = z - era * 146097;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = yoe + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = (doy - (153 * mp + 2) / 5 + 1) as u32;
    let m = if mp < 10 { mp + 3 } else { mp - 9 } as u32;
    ((if m <= 2 { y + 1 } else { y }) as i32, m, d)
}

pub fn year_frac(day: i64) -> f64 {
    let (y, _, _) = civil_from_days(day);
    let start = days_from_civil(y, 1, 1);
    let end = days_from_civil(y + 1, 1, 1);
    y as f64 + (day - start) as f64 / (end - start) as f64
}

pub fn fmt(day: i64) -> String {
    let (y, m, d) = civil_from_days(day);
    format!("{:02}.{:02}.{}", d, m, y)
}

/// Piecewise-linear interpolation over (year, value); beyond the last point grows by `growth` per year.
pub fn interp(table: &[(f64, f64)], x: f64, growth: f64) -> f64 {
    if table.is_empty() { return 0.0; }
    if x <= table[0].0 { return table[0].1; }
    for w in table.windows(2) {
        let (a, b) = (w[0], w[1]);
        if x <= b.0 { return a.1 + (b.1 - a.1) * (x - a.0) / (b.0 - a.0); }
    }
    let last = table[table.len() - 1];
    last.1 * growth.powf(x - last.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn roundtrip() {
        for z in [-1000i64, 0, 7305, 20000, 25000] {
            let (y, m, d) = civil_from_days(z);
            assert_eq!(days_from_civil(y, m, d), z);
        }
        assert_eq!(civil_from_days(days_from_civil(1990, 1, 1)), (1990, 1, 1));
    }
}
