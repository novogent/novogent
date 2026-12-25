package com.novogent.progress

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

private const val LIFETIME_MS = 24 * 60 * 60_000L
private const val LINES = "lines"

/** What the phone needs of a workspace while no JavaScript runs: its device id and a few words. */
internal class Kept(private val json: JSONObject) {
  val device: String = json.optString("device")

  /** A word in the person's language, which only JavaScript knows. */
  fun word(name: String): String = json.optString(name)
}

/** Holds ids, times and words of the interface, never what a Bot works on. */
internal object ProgressStore {
  private fun prefs(context: Context): SharedPreferences =
    context.getSharedPreferences("com.novogent.progress", Context.MODE_PRIVATE)

  fun keep(context: Context, workspace: String, told: Map<String, String>) {
    prefs(context).edit().putString("kept.$workspace", JSONObject(told).toString()).commit()
  }

  fun kept(context: Context, workspace: String): Kept? =
    prefs(context).getString("kept.$workspace", null)?.let { Kept(JSONObject(it)) }

  private fun lines(context: Context) = JSONObject(prefs(context).getString(LINES, null) ?: "{}")

  private fun write(context: Context, lines: JSONObject) =
    prefs(context).edit().putString(LINES, lines.toString()).commit()

  /**
   * Whether the update may be drawn on its line: it is newer than the last one, and the person did
   * not swipe this reply's line away. Remembered at once, so that one arriving late is dropped.
   */
  @Synchronized
  fun takes(context: Context, tag: String, update: Update): Boolean {
    val now = System.currentTimeMillis()
    val lines = lines(context)
    for (old in lines.keys().asSequence().toList()) {
      if (now - lines.getJSONObject(old).optLong("at") > LIFETIME_MS) lines.remove(old)
    }
    val line = lines.optJSONObject(tag) ?: JSONObject()
    if (update.seq <= line.optLong("seq")) return false
    lines.put(tag, line.put("seq", update.seq).put("at", now))
    write(context, lines)
    return update.ended || line.optLong("dismissed") != update.startedAt
  }

  /** The person wants no line for the reply that began at `startedAt`; the next one has one again. */
  @Synchronized
  fun dismiss(context: Context, tag: String, startedAt: Long) {
    val lines = lines(context)
    val line = lines.optJSONObject(tag) ?: return
    // Android tells of a line it took away by itself in the same way.
    if (System.currentTimeMillis() - line.optLong("at") >= Lines.LASTS_MS) return
    lines.put(tag, line.put("dismissed", startedAt))
    write(context, lines)
  }
}
