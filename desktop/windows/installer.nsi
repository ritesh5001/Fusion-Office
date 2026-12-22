; Fusion Office for Windows installer (NSIS).
; Built by scripts/build-windows.sh, which passes VERSION, APPDIR and OUTFILE.
;
; Installs for the current user only (no administrator prompt) into
; %LOCALAPPDATA%\Programs\Fusion Office, adds Start menu and desktop shortcuts,
; lists the app under "Open with" for the file types it handles, and registers
; an uninstaller in Settings > Apps.

Unicode true
!include "MUI2.nsh"
!include "LogicLib.nsh"
!include "FileFunc.nsh"

!ifndef VERSION
  !define VERSION "0.0.0"
!endif
!define APPNAME "Fusion Office"
!define EXE "FusionOffice.exe"
!define PROGID "FusionOffice.File"
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\FusionOffice"
!define WEBVIEW2GUID "{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}"

Name "${APPNAME}"
OutFile "${OUTFILE}"
InstallDir "$LOCALAPPDATA\Programs\${APPNAME}"
InstallDirRegKey HKCU "Software\FusionOffice" "InstallDir"
RequestExecutionLevel user
SetCompressor /SOLID lzma
BrandingText "${APPNAME} ${VERSION}"

VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "CompanyName" "NextGen Fusion Tech"
VIAddVersionKey "FileDescription" "${APPNAME} Setup"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "© NextGen Fusion Tech"

!define MUI_ICON "winres\icon.ico"
!define MUI_UNICON "winres\icon.ico"
!define MUI_ABORTWARNING
!define MUI_FINISHPAGE_RUN "$INSTDIR\${EXE}"
!define MUI_FINISHPAGE_RUN_TEXT "Open ${APPNAME}"

!insertmacro MUI_PAGE_WELCOME
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES
!insertmacro MUI_PAGE_FINISH
!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES
!insertmacro MUI_LANGUAGE "English"

; File types listed under "Open with" (desktop/scripts/routes.cjs OPEN_WITH).
!macro ForEachType MACRO
  !insertmacro ${MACRO} pdf
  !insertmacro ${MACRO} docx
  !insertmacro ${MACRO} doc
  !insertmacro ${MACRO} odt
  !insertmacro ${MACRO} rtf
  !insertmacro ${MACRO} xlsx
  !insertmacro ${MACRO} xlsm
  !insertmacro ${MACRO} xls
  !insertmacro ${MACRO} ods
  !insertmacro ${MACRO} pptx
  !insertmacro ${MACRO} ppt
  !insertmacro ${MACRO} odp
  !insertmacro ${MACRO} csv
  !insertmacro ${MACRO} tsv
  !insertmacro ${MACRO} md
  !insertmacro ${MACRO} json
  !insertmacro ${MACRO} txt
  !insertmacro ${MACRO} xml
  !insertmacro ${MACRO} epub
  !insertmacro ${MACRO} eml
  !insertmacro ${MACRO} msg
  !insertmacro ${MACRO} zip
  !insertmacro ${MACRO} jpg
  !insertmacro ${MACRO} jpeg
  !insertmacro ${MACRO} png
  !insertmacro ${MACRO} webp
  !insertmacro ${MACRO} gif
  !insertmacro ${MACRO} heic
  !insertmacro ${MACRO} tif
  !insertmacro ${MACRO} tiff
  !insertmacro ${MACRO} svg
  !insertmacro ${MACRO} mp4
  !insertmacro ${MACRO} mov
  !insertmacro ${MACRO} mkv
  !insertmacro ${MACRO} webm
  !insertmacro ${MACRO} mp3
  !insertmacro ${MACRO} m4a
  !insertmacro ${MACRO} wav
  !insertmacro ${MACRO} flac
!macroend

!macro AddType EXT
  WriteRegStr HKCU "Software\Classes\.${EXT}\OpenWithProgids" "${PROGID}" ""
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\SupportedTypes" ".${EXT}" ""
!macroend

!macro RemoveType EXT
  DeleteRegValue HKCU "Software\Classes\.${EXT}\OpenWithProgids" "${PROGID}"
!macroend

Function .onInit
  ; The window uses Microsoft Edge WebView2, built into Windows 11 and updated Windows 10.
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\${WEBVIEW2GUID}" "pv"
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    ReadRegStr $0 HKCU "Software\Microsoft\EdgeUpdate\Clients\${WEBVIEW2GUID}" "pv"
  ${EndIf}
  ${If} $0 == ""
  ${OrIf} $0 == "0.0.0.0"
    MessageBox MB_YESNO|MB_ICONEXCLAMATION "${APPNAME} needs the Microsoft Edge WebView2 Runtime, which isn't on this PC.$\n$\nOpen Microsoft's download page now? You can finish installing ${APPNAME} and start it once WebView2 is installed." IDNO +2
      ExecShell "open" "https://go.microsoft.com/fwlink/p/?LinkId=2124703"
  ${EndIf}
FunctionEnd

Section "Install"
  SetOutPath "$INSTDIR"
  ; Close a running copy so its files can be replaced.
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  RMDir /r "$INSTDIR\site"
  File "${APPDIR}\${EXE}"
  File /r "${APPDIR}\site"
  WriteUninstaller "$INSTDIR\Uninstall.exe"

  CreateShortcut "$SMPROGRAMS\${APPNAME}.lnk" "$INSTDIR\${EXE}"
  CreateShortcut "$DESKTOP\${APPNAME}.lnk" "$INSTDIR\${EXE}"

  ; "Open with" for supported files.
  WriteRegStr HKCU "Software\Classes\${PROGID}" "" "${APPNAME} document"
  WriteRegStr HKCU "Software\Classes\${PROGID}\DefaultIcon" "" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "Software\Classes\${PROGID}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}" "FriendlyAppName" "${APPNAME}"
  WriteRegStr HKCU "Software\Classes\Applications\${EXE}\shell\open\command" "" '"$INSTDIR\${EXE}" "%1"'
  !insertmacro ForEachType AddType
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'

  WriteRegStr HKCU "Software\FusionOffice" "InstallDir" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayName" "${APPNAME}"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKCU "${UNINSTKEY}" "Publisher" "NextGen Fusion Tech"
  WriteRegStr HKCU "${UNINSTKEY}" "URLInfoAbout" "https://www.fusionoffice.online"
  WriteRegStr HKCU "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKCU "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKCU "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Uninstall.exe"'
  WriteRegStr HKCU "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Uninstall.exe" /S'
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKCU "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  IntFmt $0 "0x%08X" $0
  WriteRegDWORD HKCU "${UNINSTKEY}" "EstimatedSize" "$0"
SectionEnd

Section "Uninstall"
  nsExec::Exec 'taskkill /IM "${EXE}" /F'
  Delete "$SMPROGRAMS\${APPNAME}.lnk"
  Delete "$DESKTOP\${APPNAME}.lnk"
  !insertmacro ForEachType RemoveType
  DeleteRegKey HKCU "Software\Classes\${PROGID}"
  DeleteRegKey HKCU "Software\Classes\Applications\${EXE}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
  DeleteRegKey HKCU "${UNINSTKEY}"
  DeleteRegKey HKCU "Software\FusionOffice"
  ; Saved settings and the WebView2 cache stay in %LOCALAPPDATA%\Fusion Office.
  RMDir /r "$INSTDIR\site"
  Delete "$INSTDIR\${EXE}"
  Delete "$INSTDIR\Uninstall.exe"
  RMDir "$INSTDIR"
SectionEnd
