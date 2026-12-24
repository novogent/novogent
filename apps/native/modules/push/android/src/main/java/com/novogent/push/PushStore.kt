package com.novogent.push

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

private const val LIFETIME_MS = 24 * 60 * 60_000L

/** What the phone needs of a workspace while no JavaScript runs: its device id and a few words. */
internal class Kept(private val json: JSONObject) {
  val device: String = json.optString("device")

  /** A word in the person's language, which only JavaScript knows. */
  fun word(name: String): String = json.optString(name)
}

/** Holds ids and words of the interface, never the text of a note. */
internal object PushStore {
  private fun prefs(context: Context): SharedPreferences =
    context.getSharedPreferences("com.novogent.push", Context.MODE_PRIVATE)

  fun keep(context: Context, workspace: String, told: Map<String, String>) {
    prefs(context).edit().putString("kept.$workspace", JSONObject(told).toString()).commit()
  }

  fun kept(context: Context, workspace: String): Kept? =
    prefs(context).getString("kept.$workspace", null)?.let { Kept(JSONObject(it)) }

  fun forget(context: Context, workspace: String) {
    prefs(context).edit().remove("kept.$workspace").commit()
  }

  /**
   * Whether `id` comes up for the first time in `list`, remembered for the longest life of a push.
   * Written before anything happens with it, so that a process that ends midway repeats nothing.
   */
  @Synchronized
  fun first(context: Context, list: String, id: String): Boolean {
    val now = System.currentTimeMillis()
    val known = JSONObject(prefs(context).getString(list, null) ?: "{}")
    for (old in known.keys().asSequence().toList()) {
      if (now - known.getLong(old) > LIFETIME_MS) known.remove(old)
    }
    if (known.has(id)) return false
    known.put(id, now)
    return prefs(context).edit().putString(list, known.toString()).commit()
  }
}
