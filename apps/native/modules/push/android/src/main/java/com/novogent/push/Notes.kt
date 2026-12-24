package com.novogent.push

import android.annotation.SuppressLint
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import org.json.JSONObject

/** One channel per kind of news, which a person can silence in the phone's own settings. */
internal enum class Channel(val word: String, val importance: Int) {
  REQUESTS("requests", NotificationManagerCompat.IMPORTANCE_HIGH),
  MESSAGES("messages", NotificationManagerCompat.IMPORTANCE_HIGH),
  CALLS("calls", NotificationManagerCompat.IMPORTANCE_HIGH),
  ROUTINES("routines", NotificationManagerCompat.IMPORTANCE_DEFAULT),
  COMPANY("company", NotificationManagerCompat.IMPORTANCE_DEFAULT);

  val id = "novogent.$word"
}

private const val APP = "Novogent"
internal const val NOTE_EXTRA = "com.novogent.push.note"
private const val OPEN_ACTION = "com.novogent.push.OPEN"
private const val IMMUTABLE = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

/** An answer that no code gave back within this time counts as not sent. */
private const val ANSWER_MS = 35_000L

/** Draws the notes of every workspace; a note's system tag starts with its workspace's id. */
internal object Notes {
  private val sending = HashMap<String, JSONObject>()

  private fun manager(context: Context) = NotificationManagerCompat.from(context)

  private fun shown(context: Context) =
    context.getSystemService(NotificationManager::class.java).activeNotifications.toList()

  fun nameChannels(context: Context, words: Map<String, String>) {
    manager(context).createNotificationChannelsCompat(
      Channel.entries.map {
        NotificationChannelCompat.Builder(it.id, it.importance)
          .setName(words[it.word] ?: it.word)
          .build()
      }
    )
  }

  @SuppressLint("MissingPermission")
  private fun post(context: Context, tag: String, id: Int, note: Notification) {
    if (manager(context).areNotificationsEnabled()) manager(context).notify(tag, id, note)
  }

  private fun draft(context: Context, channel: Channel, title: String, body: String) =
    NotificationCompat.Builder(context, channel.id)
      .setSmallIcon(R.drawable.novogent_note)
      .setContentTitle(title)
      .setContentText(body)
      .setStyle(NotificationCompat.BigTextStyle().bigText(body))
      .setAutoCancel(true)

  /** What the press or a button carries; `workspace` is where the note came from. */
  private fun request(workspace: String, tag: String, note: Note) = JSONObject()
    .put("workspace", workspace)
    .put("tag", tag)
    .put("id", note.id)
    .put("device", note.device)
    .put("href", note.href)
    .put("title", note.title)

  private fun open(context: Context, request: JSONObject): PendingIntent? {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    intent.action = OPEN_ACTION
    intent.putExtra(NOTE_EXTRA, request.toString())
    return PendingIntent.getActivity(context, request.getString("id").hashCode(), intent, IMMUTABLE)
  }

  fun show(context: Context, workspace: String, kept: Kept, note: Note) {
    val tag = "$workspace|${note.tag}"
    val group = "$workspace/${note.bot.ifEmpty { "company" }}"
    val request = request(workspace, tag, note)
    val hidden = draft(context, note.channel, APP, kept.word("general")).build()
    val draft = draft(context, note.channel, note.title.ifEmpty { APP }, note.body)
      .setWhen(note.at)
      .setShowWhen(true)
      .setSilent(note.silent)
      // A locked phone that hides what is sensitive shows the general text.
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(hidden)
      .setContentIntent(open(context, request))
      .setGroup(group)
      .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
    for ((action, title) in note.actions) {
      val answer = JSONObject(request.toString())
        .put("action", action)
        .put("decision", note.decision)
        .put("call", note.call)
      val intent = Intent(context, AnswerService::class.java)
        .setAction(action)
        .putExtra(NOTE_EXTRA, answer.toString())
      val press = PendingIntent.getService(context, "${note.id} $action".hashCode(), intent, IMMUTABLE)
      draft.addAction(
        NotificationCompat.Action.Builder(0, title, press).setAuthenticationRequired(true).build()
      )
    }
    post(context, tag, 0, draft.build())
    val others = shown(context).any { it.notification.group == group && it.tag != tag }
    if (!others) return
    val summary = draft(context, note.channel, APP, kept.word("general"))
      .setGroup(group)
      .setGroupSummary(true)
      .setGroupAlertBehavior(NotificationCompat.GROUP_ALERT_CHILDREN)
      .build()
    post(context, "$workspace|group $group", 0, summary)
  }

  /** A push that could not be read: news of the workspace, and nothing of what it is. */
  fun showGeneral(context: Context, workspace: String, kept: Kept) {
    val open = context.packageManager.getLaunchIntentForPackage(context.packageName)?.let {
      PendingIntent.getActivity(context, 0, it, IMMUTABLE)
    }
    val note = draft(context, Channel.MESSAGES, APP, kept.word("general")).setContentIntent(open)
    post(context, "$workspace|unread", 0, note.build())
  }

  /** Takes the buttons away while an answer travels, so that it cannot be pressed twice. */
  fun send(context: Context, answer: JSONObject) {
    val app = context.applicationContext
    val tag = answer.getString("tag")
    synchronized(this) { sending[tag] = answer }
    Handler(Looper.getMainLooper()).postDelayed({
      if (synchronized(this) { sending[tag] } === answer) settle(app, tag, false)
    }, ANSWER_MS)
    val note = shown(context).find { it.tag == tag }?.notification ?: return
    val kept = PushStore.kept(context, answer.getString("workspace"))
    val quiet = Notification.Builder.recoverBuilder(context, note)
      .setActions()
      .setOnlyAlertOnce(true)
      .setSubText(kept?.word("sending"))
      .build()
    post(context, tag, 0, quiet)
  }

  val busy: Boolean
    get() = synchronized(this) { sending.isNotEmpty() }

  /** The answer arrived, or did not: then the note says so and opens the page that takes it. */
  fun settle(context: Context, tag: String, sent: Boolean) {
    val answer = synchronized(this) { sending.remove(tag) } ?: return
    if (sent) {
      manager(context).cancel(tag, 0)
      tidy(context)
      return
    }
    val kept = PushStore.kept(context, answer.getString("workspace")) ?: return
    // A new press of its own: the first one may have opened its page already.
    val request = JSONObject(answer.toString()).put("id", "${answer.getString("id")} failed")
    val note = draft(context, Channel.REQUESTS, answer.getString("title"), kept.word("failed"))
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setContentIntent(open(context, request))
    post(context, tag, 0, note.build())
  }

  /** Takes away the heading of a group whose notes are gone. */
  private fun tidy(context: Context) {
    val (headings, notes) = shown(context).partition {
      it.notification.flags and Notification.FLAG_GROUP_SUMMARY != 0
    }
    val groups = notes.map { it.notification.group }.toSet()
    for (heading in headings) {
      if (heading.tag?.contains("|group ") == true && heading.notification.group !in groups)
        manager(context).cancel(heading.tag, heading.id)
    }
  }

  fun clear(context: Context, workspace: String) {
    for (note in shown(context)) {
      if (note.tag?.startsWith("$workspace|") == true) manager(context).cancel(note.tag, note.id)
    }
  }
}
