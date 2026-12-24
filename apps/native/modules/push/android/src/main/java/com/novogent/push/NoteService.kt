package com.novogent.push

import android.content.Context
import expo.modules.kotlin.exception.CodedException
import java.util.concurrent.ConcurrentHashMap
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.withTimeout
import org.unifiedpush.android.connector.FailedReason
import org.unifiedpush.android.connector.PushService
import org.unifiedpush.android.connector.UnifiedPush
import org.unifiedpush.android.connector.data.PushEndpoint
import org.unifiedpush.android.connector.data.PushMessage

private const val REGISTER_MS = 20_000L

internal class PushRefused(reason: String) :
  CodedException("PUSH_REFUSED", "Google Play services gave no push address: $reason", null)

/** The addresses being asked for, by workspace. The answers come through [NoteService]. */
internal object Registrations {
  private val waiting = ConcurrentHashMap<String, CompletableDeferred<PushEndpoint>>()

  /** Asks for this workspace's address; an address it already has comes back again. */
  suspend fun ask(context: Context, workspace: String, vapid: String): Map<String, String> {
    val answer = CompletableDeferred<PushEndpoint>()
    waiting.put(workspace, answer)?.completeExceptionally(PushRefused("asked again"))
    try {
      // Always the one inside this app. Another app on the phone would bring a relay of its own.
      UnifiedPush.saveDistributor(context, context.packageName)
      UnifiedPush.register(context, workspace, null, vapid)
      val endpoint = withTimeout(REGISTER_MS) { answer.await() }
      val keys = endpoint.pubKeySet ?: throw PushRefused("no keys")
      return mapOf("endpoint" to endpoint.url, "p256dh" to keys.pubKey, "auth" to keys.auth)
    } catch (_: TimeoutCancellationException) {
      throw PushRefused("no answer")
    } finally {
      waiting.remove(workspace, answer)
    }
  }

  fun give(workspace: String, endpoint: PushEndpoint) {
    waiting[workspace]?.complete(endpoint)
  }

  fun refuse(workspace: String, reason: String) {
    waiting[workspace]?.completeExceptionally(PushRefused(reason))
  }
}

/** Hears of addresses and pushes, also while the app is closed. */
class NoteService : PushService() {
  // An address that changes while the app is closed is told to the server at the next opening.
  override fun onNewEndpoint(endpoint: PushEndpoint, instance: String) {
    if (!endpoint.temporary) Registrations.give(instance, endpoint)
  }

  override fun onRegistrationFailed(reason: FailedReason, instance: String) =
    Registrations.refuse(instance, reason.name)

  override fun onUnregistered(instance: String) = Registrations.refuse(instance, "unregistered")

  override fun onMessage(message: PushMessage, instance: String) {
    val kept = PushStore.kept(this, instance) ?: return
    val note = if (message.decrypted) Note.read(message.content) else null
    if (note == null) return Notes.showGeneral(this, instance, kept)
    // A note to an earlier sign-in on this phone is not this person's.
    if (note.device != kept.device || !PushStore.first(this, "shown", note.id)) return
    Notes.show(this, instance, kept, note)
  }
}
