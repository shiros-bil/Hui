package com.airpstudio.generation

import android.content.Intent
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class GenerationServiceModule : Module() {
    override fun definition() = ModuleDefinition {
        Name("GenerationService")

        Function("start") {
            val context = requireNotNull(appContext.reactContext)
            val intent = Intent(context, GenerationService::class.java)
            if (Build.VERSION.SDK_INT >= 26) {
                context.startForegroundService(intent)
            } else {
                context.startService(intent)
            }
            Unit
        }

        Function("stop") {
            appContext.reactContext?.let {
                it.stopService(Intent(it, GenerationService::class.java))
            }
            Unit
        }
    }
}
