package com.novogent.progress

import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ProgressModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("NovogentProgress")

    Function("keep") { workspace: String, told: Map<String, String> ->
      Lines.nameChannel(context, told["channel"] ?: "Novogent")
      ProgressStore.keep(context, workspace, told)
    }

    Function("allowed") {
      Lines.allowed(context)
    }

    Function("settle") { tag: String, stopped: Boolean ->
      Lines.settle(context, tag, stopped)
    }
  }
}
