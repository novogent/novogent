package com.novogent.push

import android.content.Intent
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import org.json.JSONObject
import org.unifiedpush.android.connector.UnifiedPush

private const val OPENING = "onOpening"

class PushModule : Module() {
  private val context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** A pressed note nobody took yet. */
  private var opening: Map<String, Any>? = null

  /** Reads the press an activity was opened with, once, however often Android hands it over. */
  private fun read(intent: Intent?): Map<String, Any>? {
    val request = JSONObject(intent?.getStringExtra(NOTE_EXTRA) ?: return null)
    intent.removeExtra(NOTE_EXTRA)
    if (!PushStore.first(context, "opened", request.getString("id"))) return null
    return listOf("workspace", "id", "device", "href")
      .associateWith<String, Any> { request.getString(it) } + ("at" to System.currentTimeMillis())
  }

  private fun take(intent: Intent?) {
    opening = read(intent) ?: return
    sendEvent(OPENING)
  }

  override fun definition() = ModuleDefinition {
    Name("NovogentPush")

    Events(OPENING)

    OnNewIntent { take(it) }

    // On a cold start the code may be ready before the activity that holds the press.
    OnActivityEntersForeground { take(appContext.currentActivity?.intent) }

    Function("available") {
      UnifiedPush.getDistributors(context).contains(context.packageName)
    }

    AsyncFunction("register") Coroutine { workspace: String, vapid: String ->
      Registrations.ask(context, workspace, vapid)
    }

    Function("keep") { workspace: String, told: Map<String, String> ->
      Notes.nameChannels(context, told)
      PushStore.keep(context, workspace, told)
    }

    Function("nameChannels") { words: Map<String, String> ->
      Notes.nameChannels(context, words)
    }

    Function("forget") { workspace: String ->
      PushStore.forget(context, workspace)
      Notes.clear(context, workspace)
      if (opening?.get("workspace") == workspace) opening = null
      UnifiedPush.unregister(context, workspace)
    }

    Function("takeOpening") {
      val taken = opening ?: read(appContext.currentActivity?.intent)
      opening = null
      taken
    }

    Function("settle") { tag: String, sent: Boolean ->
      Notes.settle(context, tag, sent)
    }
  }
}
