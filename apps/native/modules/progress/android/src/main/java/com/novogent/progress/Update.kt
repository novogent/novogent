package com.novogent.progress

import org.json.JSONException
import org.json.JSONObject

/** One state of a long reply, as the server sends it (packages/api/src/push/progress.ts). */
internal class Update(val id: String, json: JSONObject) {
  val device: String = json.optString("device")
  val job: String = json.optString("job")
  /** Rises with every update of a job. */
  val seq: Long = json.optLong("seq")
  val ended: Boolean = json.optBoolean("ended")
  val title: String = json.optString("title")
  val body: String = json.optString("body")
  /** The body without the step's name, for a locked phone that hides what is sensitive. */
  val locked: String = json.optString("locked")
  val done: Int = json.optInt("done")
  val total: Int = json.optInt("total")
  val startedAt: Long = json.optLong("startedAt")
  val href: String = json.optString("href")
  val bot: String = json.optString("bot")
  val topic: String = json.optString("topic")
  /** The button's word, in the person's language. */
  val stop: String = json.optString("stop")

  companion object {
    /** Null for any other push, which is a note and not this module's. */
    fun read(content: ByteArray): Update? = try {
      val push = JSONObject(String(content, Charsets.UTF_8))
      push.optJSONObject("progress")
        ?.let { Update(push.optString("id"), it) }
        ?.takeIf { it.id.isNotEmpty() && it.job.isNotEmpty() && it.seq > 0 }
    } catch (_: JSONException) {
      null
    }
  }
}
