package com.aisim.game

/** JNI bridge to the Rust simulation core (libaicore.so). All data is exchanged as JSON. */
object Core {
    init { System.loadLibrary("aicore") }
    external fun newGame(cfg: String): String
    external fun loadGame(save: String): String
    external fun saveGame(): String
    external fun tick(days: Int): String
    external fun command(cmd: String): String
    external fun query(what: String): String
    external fun staticData(): String
}
