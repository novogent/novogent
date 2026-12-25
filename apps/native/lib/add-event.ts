import { addDays, type CalendarEvent, calendarFile } from "@novogent/core";
import { shareAsync } from "expo-sharing";
import { Platform } from "react-native";

import { CalendarForm, type FormEvent } from "@/modules/calendar";

import { givenFile } from "./temporary-files";

/** Whether the phone's form takes a reminder. Android's has no field for one, so none is promised. */
export const KEEPS_REMINDER = Platform.OS === "ios";

function formOf({ title, when, place, note, remind }: CalendarEvent): FormEvent {
  return {
    title,
    allDay: when.allDay,
    start: when.allDay ? Date.parse(when.first) : when.start,
    end: when.allDay ? Date.parse(addDays(when.last, 1)) : when.end,
    place: place ?? "",
    note: note ?? "",
    remind: remind ?? -1,
  };
}

/**
 * Opens the calendar's own form with the event filled in. The person saves it, and Novogent learns
 * nothing of it. A phone without such a form gets the event as a file for the app they choose.
 */
export async function addEvent(event: CalendarEvent): Promise<void> {
  if (await CalendarForm?.open(formOf(event))) return;
  const file = await givenFile(`${event.title}.ics`, async (place) =>
    place.write(calendarFile(event, Date.now())),
  );
  await shareAsync(file.uri, {
    dialogTitle: event.title,
    mimeType: "text/calendar",
    UTI: "com.apple.ical.ics",
  });
}
