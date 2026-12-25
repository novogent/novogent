import EventKit
import EventKitUI
import ExpoModulesCore

struct FormEvent: Record {
  @Field var title = ""
  @Field var start = 0.0
  @Field var end = 0.0
  @Field var allDay = false
  @Field var place = ""
  @Field var note = ""
  @Field var remind = -1
}

/// Hands a new entry to the calendar's own form. From iOS 17 that form runs outside the app, so it
/// needs no permission and the app sees neither the calendar nor what the person saved.
public final class CalendarFormModule: Module {
  private let closer = FormCloser()

  public func definition() -> ModuleDefinition {
    Name("NovogentCalendarForm")

    AsyncFunction("open") { (given: FormEvent) -> Bool in
      guard #available(iOS 17.0, *) else { return false }
      guard let screen = self.appContext?.utilities?.currentViewController() else {
        throw Exception(name: "NoScreen", description: "No screen to open the form over")
      }
      let store = EKEventStore()
      let event = EKEvent(eventStore: store)
      event.title = given.title
      event.isAllDay = given.allDay
      event.startDate = given.allDay ? day(given.start) : Date(timeIntervalSince1970: given.start / 1000)
      // EventKit counts the last day itself, not the midnight after it.
      event.endDate = given.allDay
        ? day(given.end - 86_400_000)
        : Date(timeIntervalSince1970: given.end / 1000)
      if !given.place.isEmpty { event.location = given.place }
      if !given.note.isEmpty { event.notes = given.note }
      if given.remind >= 0 { event.addAlarm(EKAlarm(relativeOffset: Double(-given.remind * 60))) }
      let form = EKEventEditViewController()
      form.eventStore = store
      form.event = event
      form.editViewDelegate = self.closer
      screen.present(form, animated: true)
      return true
    }
    .runOnQueue(.main)
  }
}

/// The midnight on the phone's own clock of a day given as its midnight in UTC.
private func day(_ milliseconds: Double) -> Date {
  var utc = Calendar(identifier: .gregorian)
  utc.timeZone = TimeZone(secondsFromGMT: 0) ?? .current
  let parts = utc.dateComponents(
    [.year, .month, .day], from: Date(timeIntervalSince1970: milliseconds / 1000))
  return Calendar(identifier: .gregorian).date(from: parts) ?? Date()
}

private final class FormCloser: NSObject, EKEventEditViewDelegate {
  func eventEditViewController(
    _ controller: EKEventEditViewController, didCompleteWith action: EKEventEditViewAction
  ) {
    controller.dismiss(animated: true)
  }
}
