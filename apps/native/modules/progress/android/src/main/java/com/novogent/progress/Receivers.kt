package com.novogent.progress

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import org.unifiedpush.android.connector.FailedReason
import org.unifiedpush.android.connector.MessagingReceiver
import org.unifiedpush.android.connector.data.PushEndpoint
import org.unifiedpush.android.connector.data.PushMessage

/** Hears every push beside NoteService of `modules/push`, which takes the notes and the addresses. */
class ProgressReceiver : MessagingReceiver() {
  override fun onNewEndpoint(context: Context, endpoint: PushEndpoint, instance: String) = Unit

  override fun onRegistrationFailed(context: Context, reason: FailedReason, instance: String) = Unit

  override fun onUnregistered(context: Context, instance: String) = Unit

  override fun onMessage(context: Context, message: PushMessage, instance: String) {
    if (!message.decrypted) return
    val update = Update.read(message.content) ?: return
    val kept = ProgressStore.kept(context, instance) ?: return
    // An update to an earlier sign-in on this phone is not this person's.
    if (update.device != kept.device) return
    val tag = Lines.tagOf(instance, update.job)
    if (!ProgressStore.takes(context, tag, update)) return
    if (update.ended) Lines.end(context, tag) else Lines.show(context, instance, kept, update)
  }
}

/** The person swiped a line away. */
class DismissReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent) {
    val tag = intent.getStringExtra(TAG_EXTRA) ?: return
    ProgressStore.dismiss(context, tag, intent.getLongExtra(STARTED_EXTRA, 0))
  }
}
