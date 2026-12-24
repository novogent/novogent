package com.novogent.push

import org.json.JSONException
import org.json.JSONObject

/** A note as the server sends it (`pack` in packages/api/src/push/notifier.ts). */
internal class Note(private val json: JSONObject) {
  val id: String = json.optString("id")
  val device: String = json.optString("device")
  val title: String = json.optString("title")
  val body: String = json.optString("body")
  val tag: String = json.optString("tag").ifEmpty { id }
  val href: String = json.optString("href")
  val bot: String = json.optString("bot")
  val at: Long = json.optLong("at", System.currentTimeMillis())
  val silent: Boolean = json.optBoolean("silent")
  private val ask: Boolean = json.optBoolean("ask")

  /** The decision the buttons answer, or the Bot whose call they deny. */
  val decision: String = json.optString("decision")
  val call: String = json.optString("call")

  val actions: List<Pair<String, String>> = buildList {
    val given = json.optJSONArray("actions") ?: return@buildList
    if (decision.isEmpty() && call.isEmpty()) return@buildList
    for (index in 0 until minOf(given.length(), 3)) {
      val action = given.optJSONObject(index) ?: continue
      val name = action.optString("action")
      val title = action.optString("title")
      if (name.isNotEmpty() && title.isNotEmpty()) add(name to title)
    }
  }

  /** The kind of news, by the tag the server gives it (`tagOf` in the same file). */
  val channel: Channel = when {
    tag.startsWith("novogent-call-") -> Channel.CALLS
    tag.startsWith("novogent-routine-") -> Channel.ROUTINES
    ask || tag.startsWith("novogent-decision-") || tag == "novogent-rules-waiting" ->
      Channel.REQUESTS
    listOf("bot", "topic", "group").any { tag.startsWith("novogent-$it-") } -> Channel.MESSAGES
    else -> Channel.COMPANY
  }

  companion object {
    fun read(content: ByteArray): Note? = try {
      Note(JSONObject(String(content, Charsets.UTF_8))).takeIf { it.id.isNotEmpty() }
    } catch (_: JSONException) {
      null
    }
  }
}
