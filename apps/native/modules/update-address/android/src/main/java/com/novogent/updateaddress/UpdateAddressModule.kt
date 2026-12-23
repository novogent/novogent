package com.novogent.updateaddress

import android.content.Context
import android.content.SharedPreferences
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

internal const val ADDRESS_KEY = "address"
internal const val SETTLED_KEY = "settled"

internal fun kept(context: Context): SharedPreferences =
  context.getSharedPreferences("com.novogent.update", Context.MODE_PRIVATE)

class UpdateAddressModule : Module() {
  private val kept
    get() = kept(appContext.reactContext ?: throw Exceptions.ReactContextLost())

  // `commit` and not `apply`: the person may close the app right after, and the next start reads this.
  override fun definition() = ModuleDefinition {
    Name("UpdateAddress")

    Function("get") {
      kept.getString(ADDRESS_KEY, null)
    }

    Function("set") { address: String ->
      kept.edit().putString(ADDRESS_KEY, address).putBoolean(SETTLED_KEY, false).commit()
      Unit
    }

    Function("settle") {
      kept.edit().putBoolean(SETTLED_KEY, true).commit()
      Unit
    }
  }
}
