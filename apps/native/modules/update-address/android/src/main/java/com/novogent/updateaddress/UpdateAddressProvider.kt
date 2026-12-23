package com.novogent.updateaddress

import android.content.ContentProvider
import android.content.ContentValues
import android.content.pm.ApplicationInfo
import android.database.Cursor
import android.net.Uri
import expo.modules.updates.UpdatesConfiguration
import expo.modules.updates.UpdatesController

/** One name for every server, so that the app finds the code it has whichever server it follows. */
private const val SCOPE_KEY = "com.novogent.bot"
private const val FIRST_WAIT_MS = 8_000

/**
 * Holds no content. Android creates providers before the application starts anything, which is
 * before expo-updates takes its configuration.
 */
class UpdateAddressProvider : ContentProvider() {
  override fun onCreate(): Boolean {
    val context = context ?: return false
    if (context.applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) return true
    val address = kept(context).getString(ADDRESS_KEY, null) ?: return true
    val wait = if (kept(context).getBoolean(SETTLED_KEY, false)) 0 else FIRST_WAIT_MS
    UpdatesController.overrideConfiguration(
      context,
      mapOf(
        UpdatesConfiguration.UPDATES_CONFIGURATION_UPDATE_URL_KEY to Uri.parse(address),
        UpdatesConfiguration.UPDATES_CONFIGURATION_SCOPE_KEY_KEY to SCOPE_KEY,
        UpdatesConfiguration.UPDATES_CONFIGURATION_LAUNCH_WAIT_MS_KEY to wait
      )
    )
    return true
  }

  override fun query(
    uri: Uri,
    projection: Array<out String>?,
    selection: String?,
    selectionArgs: Array<out String>?,
    sortOrder: String?
  ): Cursor? = null

  override fun getType(uri: Uri): String? = null

  override fun insert(uri: Uri, values: ContentValues?): Uri? = null

  override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?): Int = 0

  override fun update(
    uri: Uri,
    values: ContentValues?,
    selection: String?,
    selectionArgs: Array<out String>?
  ): Int = 0
}
