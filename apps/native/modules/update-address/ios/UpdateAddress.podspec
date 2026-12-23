Pod::Spec.new do |s|
  s.name           = 'UpdateAddress'
  s.version        = '1.0.0'
  s.summary        = 'Gives expo-updates the address of the paired Novogent server'
  s.author         = 'Novogent'
  s.homepage       = 'https://github.com/novogent/novogent'
  s.license        = 'PolyForm-Noncommercial-1.0.0'
  s.platforms      = { :ios => '16.4' }
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.dependency 'EXUpdates'

  s.source_files = '**/*.swift'
end
