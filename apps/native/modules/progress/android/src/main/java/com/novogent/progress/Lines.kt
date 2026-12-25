package com.novogent.progress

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

private const val APP = "Novogent"
private const val CHANNEL = "novogent.progress"
private const val IMMUTABLE = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE

/** A press opens the page as a note's press does; PushModule in `modules/push` reads it by this name. */
private const val NOTE_EXTRA = "com.novogent.push.note"
internal const val STOP_EXTRA = "com.novogent.progress.stop"
internal const val TAG_EXTRA = "com.novogent.progress.tag"
internal const val STARTED_EXTRA = "com.novogent.progress.started"

/** A stop that no code gave back within this time counts as not taken. */
private const val STOP_MS = 35_000L

/**
 * Draws one quiet line for each long reply. Its system tag starts with the workspace's id, as a
 * note's does, so that leaving a workspace takes its lines away too.
 */
internal object Lines {
  /** The server repeats the present state every 10 minutes; a line it no longer renews leaves. */
  const val LASTS_MS = 15 * 60_000L

  private val stopping = HashMap<String, JSONObject>()

  private fun manager(context: Context) = NotificationManagerCompat.from(context)

  fun nameChannel(context: Context, name: String) = manager(context).createNotificationChannel(
    NotificationChannelCompat.Builder(CHANNEL, NotificationManagerCompat.IMPORTANCE_LOW)
      .setName(name)
      .setShowBadge(false)
      .build()
  )

  /** Whether the person lets this phone show them, by the app's switch and the channel's. */
  fun allowed(context: Context): Boolean {
    val channel = manager(context).getNotificationChannelCompat(CHANNEL) ?: return false
    return manager(context).areNotificationsEnabled() &&
      channel.importance != NotificationManagerCompat.IMPORTANCE_NONE
  }

  fun tagOf(workspace: String, job: String) = "$workspace|$job"

  fun end(context: Context, tag: String) = manager(context).cancel(tag, 0)

  @SuppressLint("MissingPermission")
  private fun post(context: Context, tag: String, line: Notification) {
    if (allowed(context)) manager(context).notify(tag, 0, line)
  }

  /** The drawing of `modules/push`, so that both kinds carry the same icon. */
  @SuppressLint("DiscouragedApi")
  private fun icon(context: Context): Int =
    context.resources.getIdentifier("novogent_note", "drawable", context.packageName)
      .takeIf { it != 0 } ?: context.applicationInfo.icon

  private fun draft(context: Context, title: String, body: String, update: Update) =
    NotificationCompat.Builder(context, CHANNEL)
      .setSmallIcon(icon(context))
      .setContentTitle(title.ifEmpty { APP })
      .setContentText(body)
      .setProgress(update.total, update.done, false)
      .setCategory(NotificationCompat.CATEGORY_PROGRESS)
      .setWhen(update.startedAt)
      .setUsesChronometer(true)

  private fun open(context: Context, workspace: String, tag: String, update: Update): PendingIntent? {
    val intent = context.packageManager.getLaunchIntentForPackage(context.packageName) ?: return null
    val press = JSONObject()
      .put("workspace", workspace)
      .put("id", "progress ${update.id}")
      .put("device", update.device)
      .put("href", update.href)
    intent.action = "com.novogent.progress.OPEN"
    intent.putExtra(NOTE_EXTRA, press.toString())
    return PendingIntent.getActivity(context, tag.hashCode(), intent, IMMUTABLE)
  }

  private fun stop(context: Context, workspace: String, tag: String, update: Update): PendingIntent {
    val press = JSONObject()
      .put("workspace", workspace)
      .put("tag", tag)
      .put("device", update.device)
      .put("bot", update.bot)
      .put("topic", update.topic)
      .put("startedAt", update.startedAt.toString())
    val intent = Intent(context, StopService::class.java).putExtra(STOP_EXTRA, press.toString())
    return PendingIntent.getService(context, tag.hashCode(), intent, IMMUTABLE)
  }

  private fun dismissed(context: Context, tag: String, update: Update): PendingIntent {
    val intent = Intent(context, DismissReceiver::class.java)
      .putExtra(TAG_EXTRA, tag)
      .putExtra(STARTED_EXTRA, update.startedAt)
    return PendingIntent.getBroadcast(context, tag.hashCode(), intent, IMMUTABLE)
  }

  fun show(context: Context, workspace: String, kept: Kept, update: Update) {
    val tag = tagOf(workspace, update.job)
    val line = draft(context, update.title, update.body, update)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .setTimeoutAfter(LASTS_MS)
      .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
      .setPublicVersion(draft(context, APP, update.locked, update).build())
      .setContentIntent(open(context, workspace, tag, update))
      .setDeleteIntent(dismissed(context, tag, update))
    if (synchronized(this) { stopping.containsKey(tag) }) line.setSubText(kept.word("stopping"))
    else if (update.stop.isNotEmpty())
      line.addAction(
        NotificationCompat.Action.Builder(0, update.stop, stop(context, workspace, tag, update))
          .setAuthenticationRequired(true)
          .build()
      )
    post(context, tag, line.build())
  }

  /** Redraws a line that is still there, without its button. */
  private fun say(context: Context, tag: String, words: String?) {
    val line = context.getSystemService(NotificationManager::class.java).activeNotifications
      .find { it.tag == tag }?.notification ?: return
    val quiet = Notification.Builder.recoverBuilder(context, line).setActions().setSubText(words)
    post(context, tag, quiet.build())
  }

  val busy: Boolean
    get() = synchronized(this) { stopping.isNotEmpty() }

  /** Takes the button away while the stop travels; false when one is on its way already. */
  fun send(context: Context, press: JSONObject): Boolean {
    val app = context.applicationContext
    val tag = press.getString("tag")
    synchronized(this) {
      if (stopping.containsKey(tag)) return false
      stopping[tag] = press
    }
    Handler(Looper.getMainLooper()).postDelayed({
      if (synchronized(this) { stopping[tag] } === press) settle(app, tag, false)
    }, STOP_MS)
    say(context, tag, ProgressStore.kept(context, press.getString("workspace"))?.word("stopping"))
    return true
  }

  /** The server stopped the reply and the line leaves, or the line says that it did not. */
  fun settle(context: Context, tag: String, stopped: Boolean) {
    val press = synchronized(this) { stopping.remove(tag) } ?: return
    if (!stopped) {
      val kept = ProgressStore.kept(context, press.getString("workspace"))
      return say(context, tag, kept?.word("failed"))
    }
    ProgressStore.dismiss(context, tag, press.getString("startedAt").toLong())
    end(context, tag)
  }
}
