import { type NativeModule, requireOptionalNativeModule } from "expo";

/**
 * What the form is filled with. Times are epoch milliseconds; those of whole days are midnights in
 * UTC, `end` being the one after the last day.
 */
export interface FormEvent {
  title: string;
  start: number;
  end: number;
  allDay: boolean;
  place: string;
  note: string;
  /** Minutes before the start; -1 for none. Android's form takes no reminder. */
  remind: number;
}

declare class CalendarFormModule extends NativeModule {
  /**
   * Opens the system's own form for a new entry, which the person saves or closes. False when this
   * phone has none that asks for no permission: an iPhone before iOS 17, an Android without a calendar.
   */
  open(event: FormEvent): Promise<boolean>;
}

/** The form of the phone's own calendar. Null in an app built before this module. */
export const CalendarForm = requireOptionalNativeModule<CalendarFormModule>("NovogentCalendarForm");
