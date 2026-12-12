Pod::Spec.new do |s|
  s.name           = 'FoMedia'
  s.version        = '1.0.0'
  s.summary        = 'Native video edits and document scanning for Fusion Office'
  s.description    = 'Trim, resize, compress and mute videos with AVFoundation; scan paper with VisionKit.'
  s.license        = 'UNLICENSED'
  s.author         = 'Fusion Office'
  s.homepage       = 'https://github.com/ritesh5001/Fusion-Office'
  s.platforms      = { :ios => '16.4' }
  s.swift_version  = '5.9'
  s.source         = { git: '' }
  s.static_framework = true

  s.dependency 'ExpoModulesCore'
  s.frameworks = 'AVFoundation', 'VisionKit'

  s.pod_target_xcconfig = { 'DEFINES_MODULE' => 'YES' }
  s.source_files = "**/*.{h,m,swift}"
end
