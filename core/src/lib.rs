//! AI Industry Simulator — simulation core (Rust). Exposed to Kotlin via JNI with a JSON protocol.

pub mod calendar;
pub mod data;
pub mod game;
pub mod model;
pub mod techs;

use game::{Config, Game};
use serde_json::{json, Value};
use std::sync::Mutex;

static GAME: Mutex<Option<Game>> = Mutex::new(None);

pub fn api_new(cfg_json: &str) -> String {
    let cfg: Config = serde_json::from_str(cfg_json).unwrap_or_default();
    let g = Game::new(cfg);
    let s = g.summary().to_string();
    *GAME.lock().unwrap() = Some(g);
    s
}

pub fn api_load(save: &str) -> String {
    match serde_json::from_str::<Game>(save) {
        Ok(mut g) => { g.refresh_bonus(); let s = g.summary().to_string(); *GAME.lock().unwrap() = Some(g); s }
        Err(e) => json!({"error": format!("Сохранение повреждено: {}", e)}).to_string(),
    }
}

pub fn api_save() -> String {
    GAME.lock().unwrap().as_ref().map(|g| serde_json::to_string(g).unwrap_or_default()).unwrap_or_default()
}

pub fn api_tick(days: u32) -> String {
    let mut lock = GAME.lock().unwrap();
    match lock.as_mut() { Some(g) => { g.tick(days); g.summary().to_string() } None => "{}".into() }
}

pub fn api_command(cmd: &str) -> String {
    let mut lock = GAME.lock().unwrap();
    let Some(g) = lock.as_mut() else { return json!({"ok": false, "msg": "Нет игры"}).to_string() };
    let v: Value = serde_json::from_str(cmd).unwrap_or(Value::Null);
    g.command(&v).to_string()
}

pub fn api_query(what: &str) -> String {
    let lock = GAME.lock().unwrap();
    let Some(g) = lock.as_ref() else { return "{}".into() };
    match what {
        "summary" => g.summary().to_string(),
        "state" => serde_json::to_string(g).unwrap_or_default(),
        "catalog" => g.catalog().to_string(),
        "ranking" => g.ranking().to_string(),
        _ => "{}".into(),
    }
}

/// Static data that does not need a running game (for the new-game screen).
pub fn api_static() -> String {
    json!({"countries": data::COUNTRIES, "accessed": data::DATA_ACCESSED}).to_string()
}

mod jni_bridge {
    use jni::objects::{JClass, JString};
    use jni::sys::{jint, jstring};
    use jni::JNIEnv;

    fn s(env: &mut JNIEnv, j: &JString) -> String { env.get_string(j).map(|x| x.into()).unwrap_or_default() }
    fn out(env: &mut JNIEnv, v: String) -> jstring { env.new_string(v).map(|x| x.into_raw()).unwrap_or(std::ptr::null_mut()) }

    #[no_mangle]
    pub extern "system" fn Java_com_aisim_game_Core_newGame(mut env: JNIEnv, _: JClass, cfg: JString) -> jstring {
        let c = s(&mut env, &cfg); let r = super::api_new(&c); out(&mut env, r)
    }
    #[no_mangle]
    pub extern "system" fn Java_com_aisim_game_Core_loadGame(mut env: JNIEnv, _: JClass, save: JString) -> jstring {
        let c = s(&mut env, &save); let r = super::api_load(&c); out(&mut env, r)
    }
    #[no_mangle]
    pub extern "system" fn Java_com_aisim_game_Core_saveGame(mut env: JNIEnv, _: JClass) -> jstring {
        let r = super::api_save(); out(&mut env, r)
    }
    #[no_mangle]
    pub extern "system" fn Java_com_aisim_game_Core_tick(mut env: JNIEnv, _: JClass, days: jint) -> jstring {
        let r = super::api_tick(days.max(0) as u32); out(&mut env, r)
    }
    #[no_mangle]
    pub extern "system" fn Java_com_aisim_game_Core_command(mut env: JNIEnv, _: JClass, cmd: JString) -> jstring {
        let c = s(&mut env, &cmd); let r = super::api_command(&c); out(&mut env, r)
    }
    #[no_mangle]
    pub extern "system" fn Java_com_aisim_game_Core_query(mut env: JNIEnv, _: JClass, what: JString) -> jstring {
        let c = s(&mut env, &what); let r = super::api_query(&c); out(&mut env, r)
    }
    #[no_mangle]
    pub extern "system" fn Java_com_aisim_game_Core_staticData(mut env: JNIEnv, _: JClass) -> jstring {
        let r = super::api_static(); out(&mut env, r)
    }
}
