Pod::Spec.new do |s|
  s.name           = 'NovogentCalendar'
  s.version        = '1.0.0'
  s.summary        = "Opens the calendar's own form for an entry a Bot wrote"
  s.author         = 'Novogent'
  s.homepage       = 'https://github.com/novogent/novogent'
  s.license        = 'PolyForm-Noncommercial-1.0.0'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'EventKit', 'EventKitUI'

  s.source_files = '**/*.swift'
end
