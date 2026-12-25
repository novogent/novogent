package com.novogent.calendar

import android.content.ActivityNotFoundException
import android.content.Intent
import android.provider.CalendarContract
import android.provider.CalendarContract.Events
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class FormEvent : Record {
  @Field val title: String = ""
  @Field val start: Double = 0.0
  @Field val end: Double = 0.0
  @Field val allDay: Boolean = false
  @Field val place: String = ""
  @Field val note: String = ""
}

/** Hands a new entry to the phone's calendar app. The app itself may read and write none. */
class CalendarFormModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NovogentCalendarForm")

    AsyncFunction("open") { event: FormEvent ->
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      val form = Intent(Intent.ACTION_INSERT, Events.CONTENT_URI)
        .putExtra(Events.TITLE, event.title)
        .putExtra(Events.EVENT_LOCATION, event.place)
        .putExtra(Events.DESCRIPTION, event.note)
        .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, event.start.toLong())
        .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, event.end.toLong())
        .putExtra(CalendarContract.EXTRA_EVENT_ALL_DAY, event.allDay)
      try {
        activity.startActivity(form)
        true
      } catch (_: ActivityNotFoundException) {
        false
      }
    }
  }
}
