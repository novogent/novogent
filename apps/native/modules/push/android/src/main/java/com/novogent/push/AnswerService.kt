package com.novogent.push

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import org.json.JSONObject

/** The name `index.ts` registers the answer's code under. */
private const val TASK = "NovogentAnswer"
private const val TASK_MS = 30_000L

/**
 * Runs a note's button in JavaScript, which holds the person's sign-in, with no screen. The first
 * press of a note's buttons counts, and none is repeated when Android ends the app meanwhile.
 */
class AnswerService : HeadlessJsTaskService() {
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    super.onStartCommand(intent, flags, startId)
    if (!Notes.busy) stopSelf(startId)
    return START_NOT_STICKY
  }

  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val answer = JSONObject(intent?.getStringExtra(NOTE_EXTRA) ?: return null)
    if (!PushStore.first(this, "answered", answer.getString("id"))) return null
    Notes.send(this, answer)
    val data = Arguments.createMap()
    for (key in answer.keys()) data.putString(key, answer.getString(key))
    return HeadlessJsTaskConfig(TASK, data, TASK_MS, true)
  }
}
