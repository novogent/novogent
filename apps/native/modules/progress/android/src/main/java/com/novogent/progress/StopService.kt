package com.novogent.progress

import android.content.Intent
import com.facebook.react.HeadlessJsTaskService
import com.facebook.react.bridge.Arguments
import com.facebook.react.jstasks.HeadlessJsTaskConfig
import org.json.JSONObject

/** The name `index.ts` registers the stop's code under. */
private const val TASK = "NovogentStop"
private const val TASK_MS = 30_000L

/** Runs a line's Stop in JavaScript, which holds the person's sign-in, with no screen. */
class StopService : HeadlessJsTaskService() {
  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    super.onStartCommand(intent, flags, startId)
    if (!Lines.busy) stopSelf(startId)
    return START_NOT_STICKY
  }

  override fun getTaskConfig(intent: Intent?): HeadlessJsTaskConfig? {
    val press = JSONObject(intent?.getStringExtra(STOP_EXTRA) ?: return null)
    if (!Lines.send(this, press)) return null
    val data = Arguments.createMap()
    for (key in press.keys()) data.putString(key, press.getString(key))
    return HeadlessJsTaskConfig(TASK, data, TASK_MS, true)
  }
}
