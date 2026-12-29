; Instalator „Phone as USB Drive by Paker” – NSIS 3, kodowanie UTF-8 z BOM
; Plik generowany: tools/gen-nsi.py z tools/phonelink.nsi.in
Unicode true
ManifestDPIAware true
!define APPNAME "Phone as USB Drive by Paker"
!define EXE "Phone as USB Drive by Paker.exe"
!ifndef VERSION
  !define VERSION "1.0.0"
!endif
!ifndef SRCDIR
  !define SRCDIR "..\dist\win-unpacked"
!endif
!define UNINSTKEY "Software\Microsoft\Windows\CurrentVersion\Uninstall\PakerPhoneLink"

OutFile "Phone-Link-Setup-${VERSION}.exe"
InstallDir "$PROGRAMFILES64\Phone as USB Drive by Paker"
InstallDirRegKey HKLM "${UNINSTKEY}" "InstallLocation"
RequestExecutionLevel admin
SetCompressor /SOLID lzma
SetCompressorDictSize 64
VIProductVersion "${VERSION}.0"
VIAddVersionKey "ProductName" "${APPNAME}"
VIAddVersionKey "FileDescription" "Instalator ${APPNAME}"
VIAddVersionKey "FileVersion" "${VERSION}"
VIAddVersionKey "ProductVersion" "${VERSION}"
VIAddVersionKey "LegalCopyright" "Copyright © 2026 PakerSoft (pakersoft.com) – licencja GPL v3"
VIAddVersionKey "CompanyName" "PakerSoft"

!include "MUI2.nsh"
!include "x64.nsh"
!include "FileFunc.nsh"
!include "LogicLib.nsh"
!include "nsDialogs.nsh"

!define MUI_ICON "icon.ico"
!define MUI_UNICON "icon.ico"
!define MUI_WELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_UNWELCOMEFINISHPAGE_BITMAP "welcome.bmp"
!define MUI_HEADERIMAGE
!define MUI_HEADERIMAGE_RIGHT
!define MUI_HEADERIMAGE_BITMAP "header.bmp"
!define MUI_ABORTWARNING
!define MUI_LANGDLL_REGISTRY_ROOT "HKLM"
!define MUI_LANGDLL_REGISTRY_KEY "Software\Paker\PhoneLink"
!define MUI_LANGDLL_REGISTRY_VALUENAME "InstallerLanguage"

!define MUI_WELCOMEPAGE_TITLE "$(T_WELCOME)"
!define MUI_WELCOMEPAGE_TEXT "$(T_WELCOME_TEXT)"
!define MUI_PAGE_CUSTOMFUNCTION_SHOW WelcomeAnimShow
!define MUI_PAGE_CUSTOMFUNCTION_LEAVE WelcomeAnimLeave
!insertmacro MUI_PAGE_WELCOME
Page custom LangPageShow LangPageLeave

; ───── animowany ekran powitalny (4 klatki, kolejność tam i z powrotem) ─────
Var AnimIdx
Var AnimImg
Function WelcomeAnimShow
  InitPluginsDir
  File "/oname=$PLUGINSDIR\wa1.bmp" "welcome-1.bmp"
  File "/oname=$PLUGINSDIR\wa2.bmp" "welcome-2.bmp"
  File "/oname=$PLUGINSDIR\wa3.bmp" "welcome-3.bmp"
  File "/oname=$PLUGINSDIR\wa4.bmp" "welcome-4.bmp"
  StrCpy $AnimIdx 0
  StrCpy $AnimImg ""
  ${NSD_CreateTimer} WelcomeAnimTick 250
FunctionEnd
Function WelcomeAnimTick
  Push $0
  IntOp $AnimIdx $AnimIdx + 1
  ${If} $AnimIdx >= 6
    StrCpy $AnimIdx 0
  ${EndIf}
  ${If} $AnimIdx > 3
    IntOp $0 7 - $AnimIdx
  ${Else}
    IntOp $0 $AnimIdx + 1
  ${EndIf}
  ${If} $AnimImg != ""
    ${NSD_FreeImage} $AnimImg
  ${EndIf}
  ${NSD_SetStretchedImage} $mui.WelcomePage.Image "$PLUGINSDIR\wa$0.bmp" $AnimImg
  Pop $0
FunctionEnd
Function WelcomeAnimLeave
  ${NSD_KillTimer} WelcomeAnimTick
FunctionEnd

!insertmacro MUI_PAGE_LICENSE "license.txt"
!insertmacro MUI_PAGE_DIRECTORY
!insertmacro MUI_PAGE_INSTFILES

!define MUI_FINISHPAGE_TITLE "$(T_FINISH)"
!define MUI_FINISHPAGE_TEXT "$(T_FINISH_TEXT)"
!define MUI_FINISHPAGE_RUN ""
!define MUI_FINISHPAGE_RUN_TEXT "$(T_RUN)"
!define MUI_FINISHPAGE_RUN_FUNCTION RunAsUser
!define MUI_PAGE_CUSTOMFUNCTION_SHOW FinishImgShow
!insertmacro MUI_PAGE_FINISH

!insertmacro MUI_UNPAGE_CONFIRM
!insertmacro MUI_UNPAGE_INSTFILES

!define LP_FULL
!insertmacro MUI_LANGUAGE "English"
!insertmacro MUI_LANGUAGE "Polish"
!insertmacro MUI_LANGUAGE "German"
!insertmacro MUI_LANGUAGE "French"
!insertmacro MUI_LANGUAGE "Spanish"
!insertmacro MUI_LANGUAGE "Italian"
!insertmacro MUI_LANGUAGE "PortugueseBR"
!insertmacro MUI_LANGUAGE "Dutch"
!insertmacro MUI_LANGUAGE "Czech"
!insertmacro MUI_LANGUAGE "Slovak"
!insertmacro MUI_LANGUAGE "Ukrainian"
!insertmacro MUI_LANGUAGE "Russian"
!insertmacro MUI_LANGUAGE "Turkish"
!insertmacro MUI_LANGUAGE "SimpChinese"
!include "langpage.nsh"
!include "skroty.nsh"
!insertmacro MUI_RESERVEFILE_LANGDLL

Name "$(APPTITLE)"
BrandingText "$(APPTITLE) ${VERSION}"
LangString T_WELCOME_TEXT ${LANG_ENGLISH} "Your phone replaces a USB drive, webcam, microphone and speaker for this computer.$\r$\n$\r$\nIt works over Wi-Fi in the same network or a USB cable, without a cloud or an account. Install the same program on your Android phone.$\r$\n$\r$\nClick Next to continue."
LangString T_WELCOME_TEXT ${LANG_POLISH} "Telefon zastąpi pendrive, kamerę, mikrofon i głośnik tego komputera.$\r$\n$\r$\nDziała przez Wi-Fi w tej samej sieci albo kabel USB, bez chmury i konta. Zainstaluj ten sam program na telefonie z Androidem.$\r$\n$\r$\nKliknij Dalej, aby kontynuować."
LangString T_WELCOME_TEXT ${LANG_GERMAN} "Ihr Handy ersetzt USB-Stick, Webcam, Mikrofon und Lautsprecher dieses Computers.$\r$\n$\r$\nÜber WLAN im selben Netzwerk oder USB-Kabel, ohne Cloud und Konto. Installieren Sie dasselbe Programm auf Ihrem Android-Handy.$\r$\n$\r$\nKlicken Sie auf Weiter."
LangString T_WELCOME_TEXT ${LANG_FRENCH} "Votre téléphone remplace une clé USB, une webcam, un micro et un haut-parleur.$\r$\n$\r$\nPar Wi-Fi sur le même réseau ou par câble USB, sans cloud ni compte. Installez le même programme sur votre téléphone Android.$\r$\n$\r$\nCliquez sur Suivant pour continuer."
LangString T_WELCOME_TEXT ${LANG_SPANISH} "Tu móvil sustituye una memoria USB, una cámara web, un micrófono y un altavoz.$\r$\n$\r$\nPor Wi-Fi en la misma red o por cable USB, sin nube ni cuenta. Instala el mismo programa en tu móvil Android.$\r$\n$\r$\nHaz clic en Siguiente para continuar."
LangString T_WELCOME_TEXT ${LANG_ITALIAN} "Il telefono sostituisce chiavetta USB, webcam, microfono e altoparlante.$\r$\n$\r$\nTramite Wi-Fi nella stessa rete o cavo USB, senza cloud né account. Installa lo stesso programma sul telefono Android.$\r$\n$\r$\nFai clic su Avanti per continuare."
LangString T_WELCOME_TEXT ${LANG_PORTUGUESEBR} "O telemóvel substitui uma pen USB, uma webcam, um microfone e um altifalante.$\r$\n$\r$\nPor Wi-Fi na mesma rede ou cabo USB, sem nuvem nem conta. Instale o mesmo programa no telemóvel Android.$\r$\n$\r$\nClique em Seguinte para continuar."
LangString T_WELCOME_TEXT ${LANG_DUTCH} "Uw telefoon vervangt een USB-stick, webcam, microfoon en luidspreker.$\r$\n$\r$\nVia wifi in hetzelfde netwerk of een USB-kabel, zonder cloud of account. Installeer hetzelfde programma op uw Android-telefoon.$\r$\n$\r$\nKlik op Volgende om door te gaan."
LangString T_WELCOME_TEXT ${LANG_CZECH} "Telefon nahradí flash disk, webkameru, mikrofon a reproduktor tohoto počítače.$\r$\n$\r$\nPřes Wi-Fi ve stejné síti nebo kabel USB, bez cloudu a účtu. Nainstalujte stejný program do telefonu s Androidem.$\r$\n$\r$\nPokračujte kliknutím na Další."
LangString T_WELCOME_TEXT ${LANG_SLOVAK} "Telefón nahradí USB kľúč, webkameru, mikrofón a reproduktor tohto počítača.$\r$\n$\r$\nCez Wi-Fi v rovnakej sieti alebo kábel USB, bez cloudu a účtu. Nainštalujte rovnaký program do telefónu s Androidom.$\r$\n$\r$\nPokračujte kliknutím na Ďalej."
LangString T_WELCOME_TEXT ${LANG_UKRAINIAN} "Телефон замінить флешку, вебкамеру, мікрофон і динамік цього комп’ютера.$\r$\n$\r$\nЧерез Wi-Fi в одній мережі або кабель USB, без хмари й облікового запису. Установіть цю саму програму на телефон з Android.$\r$\n$\r$\nНатисніть «Далі», щоб продовжити."
LangString T_WELCOME_TEXT ${LANG_RUSSIAN} "Телефон заменит флешку, веб-камеру, микрофон и динамик этого компьютера.$\r$\n$\r$\nПо Wi-Fi в одной сети или кабелю USB, без облака и аккаунта. Установите эту же программу на телефон с Android.$\r$\n$\r$\nНажмите «Далее», чтобы продолжить."
LangString T_WELCOME_TEXT ${LANG_TURKISH} "Telefonunuz USB bellek, web kamerası, mikrofon ve hoparlör yerine geçer.$\r$\n$\r$\nAynı ağda Wi-Fi veya USB kablosuyla, bulut ve hesap olmadan çalışır. Aynı programı Android telefonunuza da yükleyin.$\r$\n$\r$\nDevam etmek için İleri’ye tıklayın."
LangString T_WELCOME_TEXT ${LANG_SIMPCHINESE} "手机可代替这台电脑的U盘、摄像头、麦克风和扬声器。$\r$\n$\r$\n通过同一网络的 Wi-Fi 或 USB 数据线工作，无需云端和账户。请在安卓手机上安装同一程序。$\r$\n$\r$\n单击“下一步”继续。"
LangString T_FINISH ${LANG_ENGLISH} "Done"
LangString T_FINISH ${LANG_POLISH} "Gotowe"
LangString T_FINISH ${LANG_GERMAN} "Fertig"
LangString T_FINISH ${LANG_FRENCH} "Terminé"
LangString T_FINISH ${LANG_SPANISH} "Listo"
LangString T_FINISH ${LANG_ITALIAN} "Fatto"
LangString T_FINISH ${LANG_PORTUGUESEBR} "Pronto"
LangString T_FINISH ${LANG_DUTCH} "Klaar"
LangString T_FINISH ${LANG_CZECH} "Hotovo"
LangString T_FINISH ${LANG_SLOVAK} "Hotovo"
LangString T_FINISH ${LANG_UKRAINIAN} "Готово"
LangString T_FINISH ${LANG_RUSSIAN} "Готово"
LangString T_FINISH ${LANG_TURKISH} "Tamam"
LangString T_FINISH ${LANG_SIMPCHINESE} "完成"
LangString T_FINISH_TEXT ${LANG_ENGLISH} "Phone as USB Drive, Webcam and Mic by Paker is installed.$\r$\n$\r$\nNow open the program on your phone and turn on sharing."
LangString T_FINISH_TEXT ${LANG_POLISH} "Telefon jako Pendrive, Kamera i Mikrofon by Paker – program jest zainstalowany.$\r$\n$\r$\nTeraz otwórz program na telefonie i włącz udostępnianie."
LangString T_FINISH_TEXT ${LANG_GERMAN} "Handy als USB-Stick, Webcam und Mikrofon by Paker ist installiert.$\r$\n$\r$\nÖffnen Sie nun das Programm auf dem Handy und schalten Sie die Freigabe ein."
LangString T_FINISH_TEXT ${LANG_FRENCH} "Téléphone clé USB, webcam et micro by Paker est installé.$\r$\n$\r$\nOuvrez maintenant le programme sur le téléphone et activez le partage."
LangString T_FINISH_TEXT ${LANG_SPANISH} "Móvil como USB, cámara web y micrófono by Paker está instalado.$\r$\n$\r$\nAhora abre el programa en el móvil y activa el uso compartido."
LangString T_FINISH_TEXT ${LANG_ITALIAN} "Telefono come chiavetta, webcam e microfono by Paker è installato.$\r$\n$\r$\nOra apri il programma sul telefono e attiva la condivisione."
LangString T_FINISH_TEXT ${LANG_PORTUGUESEBR} "Telemóvel como pen USB, webcam e microfone by Paker está instalado.$\r$\n$\r$\nAgora abra o programa no telemóvel e ative a partilha."
LangString T_FINISH_TEXT ${LANG_DUTCH} "Telefoon als USB-stick, webcam en microfoon by Paker is geïnstalleerd.$\r$\n$\r$\nOpen nu het programma op de telefoon en schakel delen in."
LangString T_FINISH_TEXT ${LANG_CZECH} "Telefon jako flash disk, kamera a mikrofon by Paker – program je nainstalován.$\r$\n$\r$\nTeď otevřete program v telefonu a zapněte sdílení."
LangString T_FINISH_TEXT ${LANG_SLOVAK} "Telefón ako USB kľúč, kamera a mikrofón by Paker – program je nainštalovaný.$\r$\n$\r$\nTeraz otvorte program v telefóne a zapnite zdieľanie."
LangString T_FINISH_TEXT ${LANG_UKRAINIAN} "Телефон як флешка, камера й мікрофон by Paker встановлено.$\r$\n$\r$\nТепер відкрийте програму на телефоні й увімкніть доступ."
LangString T_FINISH_TEXT ${LANG_RUSSIAN} "Телефон как флешка, камера и микрофон by Paker – программа установлена.$\r$\n$\r$\nТеперь откройте программу на телефоне и включите доступ."
LangString T_FINISH_TEXT ${LANG_TURKISH} "Telefon: USB Bellek, Kamera ve Mikrofon by Paker yüklendi.$\r$\n$\r$\nŞimdi telefonda programı açın ve paylaşımı etkinleştirin."
LangString T_FINISH_TEXT ${LANG_SIMPCHINESE} "手机变U盘、摄像头和麦克风 by Paker 已安装。$\r$\n$\r$\n现在在手机上打开程序并开启共享。"
LangString T_RUN ${LANG_ENGLISH} "Run Phone as USB Drive, Webcam and Mic by Paker"
LangString T_RUN ${LANG_POLISH} "Uruchom Telefon jako Pendrive, Kamera i Mikrofon by Paker"
LangString T_RUN ${LANG_GERMAN} "Starten: Handy als USB-Stick, Webcam und Mikrofon by Paker"
LangString T_RUN ${LANG_FRENCH} "Lancer Téléphone clé USB, webcam et micro by Paker"
LangString T_RUN ${LANG_SPANISH} "Ejecutar Móvil como USB, cámara web y micrófono by Paker"
LangString T_RUN ${LANG_ITALIAN} "Avvia Telefono come chiavetta, webcam e microfono by Paker"
LangString T_RUN ${LANG_PORTUGUESEBR} "Executar Telemóvel como pen USB, webcam e microfone by Paker"
LangString T_RUN ${LANG_DUTCH} "Start Telefoon als USB-stick, webcam en microfoon by Paker"
LangString T_RUN ${LANG_CZECH} "Spustit Telefon jako flash disk, kamera a mikrofon by Paker"
LangString T_RUN ${LANG_SLOVAK} "Spustiť Telefón ako USB kľúč, kamera a mikrofón by Paker"
LangString T_RUN ${LANG_UKRAINIAN} "Запустити Телефон як флешка, камера й мікрофон by Paker"
LangString T_RUN ${LANG_RUSSIAN} "Запустить Телефон как флешка, камера и микрофон by Paker"
LangString T_RUN ${LANG_TURKISH} "Çalıştır: Telefon: USB Bellek, Kamera ve Mikrofon by Paker"
LangString T_RUN ${LANG_SIMPCHINESE} "运行 手机变U盘、摄像头和麦克风 by Paker"
LangString M_X64 ${LANG_ENGLISH} "This program requires 64-bit Windows 10 or 11."
LangString M_X64 ${LANG_POLISH} "Ten program wymaga 64-bitowego Windows 10 lub 11."
LangString M_X64 ${LANG_GERMAN} "Dieses Programm benötigt Windows 10 oder 11 (64 Bit)."
LangString M_X64 ${LANG_FRENCH} "Ce programme nécessite Windows 10 ou 11 en 64 bits."
LangString M_X64 ${LANG_SPANISH} "Este programa requiere Windows 10 u 11 de 64 bits."
LangString M_X64 ${LANG_ITALIAN} "Questo programma richiede Windows 10 o 11 a 64 bit."
LangString M_X64 ${LANG_PORTUGUESEBR} "Este programa requer Windows 10 ou 11 de 64 bits."
LangString M_X64 ${LANG_DUTCH} "Dit programma vereist 64-bits Windows 10 of 11."
LangString M_X64 ${LANG_CZECH} "Tento program vyžaduje 64bitový Windows 10 nebo 11."
LangString M_X64 ${LANG_SLOVAK} "Tento program vyžaduje 64-bitový Windows 10 alebo 11."
LangString M_X64 ${LANG_UKRAINIAN} "Для програми потрібна 64-бітна Windows 10 або 11."
LangString M_X64 ${LANG_RUSSIAN} "Для программы нужна 64-разрядная Windows 10 или 11."
LangString M_X64 ${LANG_TURKISH} "Bu program 64 bit Windows 10 veya 11 gerektirir."
LangString M_X64 ${LANG_SIMPCHINESE} "本程序需要 64 位 Windows 10 或 11。"
LangString M_SHORTCUT ${LANG_ENGLISH} "Use the phone as a USB drive, webcam and microphone"
LangString M_SHORTCUT ${LANG_POLISH} "Telefon jako pendrive, kamera i mikrofon"
LangString M_SHORTCUT ${LANG_GERMAN} "Handy als USB-Stick, Webcam und Mikrofon"
LangString M_SHORTCUT ${LANG_FRENCH} "Téléphone comme clé USB, webcam et micro"
LangString M_SHORTCUT ${LANG_SPANISH} "Móvil como USB, cámara web y micrófono"
LangString M_SHORTCUT ${LANG_ITALIAN} "Telefono come chiavetta, webcam e microfono"
LangString M_SHORTCUT ${LANG_PORTUGUESEBR} "Telemóvel como pen USB, webcam e microfone"
LangString M_SHORTCUT ${LANG_DUTCH} "Telefoon als USB-stick, webcam en microfoon"
LangString M_SHORTCUT ${LANG_CZECH} "Telefon jako flash disk, kamera a mikrofon"
LangString M_SHORTCUT ${LANG_SLOVAK} "Telefón ako USB kľúč, kamera a mikrofón"
LangString M_SHORTCUT ${LANG_UKRAINIAN} "Телефон як флешка, камера й мікрофон"
LangString M_SHORTCUT ${LANG_RUSSIAN} "Телефон как флешка, камера и микрофон"
LangString M_SHORTCUT ${LANG_TURKISH} "Telefon USB bellek, kamera ve mikrofon olarak"
LangString M_SHORTCUT ${LANG_SIMPCHINESE} "把手机用作U盘、摄像头和麦克风"
LangString APPTITLE ${LANG_ENGLISH} "Phone as USB Drive, Webcam and Mic by Paker"
LangString T_WELCOME ${LANG_ENGLISH} "Phone as USB Drive, Webcam and Mic by Paker"
LangString APPTITLE ${LANG_POLISH} "Telefon jako Pendrive, Kamera i Mikrofon by Paker"
LangString T_WELCOME ${LANG_POLISH} "Telefon jako Pendrive, Kamera i Mikrofon by Paker"
LangString APPTITLE ${LANG_GERMAN} "Handy als USB-Stick, Webcam und Mikrofon by Paker"
LangString T_WELCOME ${LANG_GERMAN} "Handy als USB-Stick, Webcam und Mikrofon by Paker"
LangString APPTITLE ${LANG_FRENCH} "Téléphone clé USB, webcam et micro by Paker"
LangString T_WELCOME ${LANG_FRENCH} "Téléphone clé USB, webcam et micro by Paker"
LangString APPTITLE ${LANG_SPANISH} "Móvil como USB, cámara web y micrófono by Paker"
LangString T_WELCOME ${LANG_SPANISH} "Móvil como USB, cámara web y micrófono by Paker"
LangString APPTITLE ${LANG_ITALIAN} "Telefono come chiavetta, webcam e microfono by Paker"
LangString T_WELCOME ${LANG_ITALIAN} "Telefono come chiavetta, webcam e microfono by Paker"
LangString APPTITLE ${LANG_PORTUGUESEBR} "Telemóvel como pen USB, webcam e microfone by Paker"
LangString T_WELCOME ${LANG_PORTUGUESEBR} "Telemóvel como pen USB, webcam e microfone by Paker"
LangString APPTITLE ${LANG_DUTCH} "Telefoon als USB-stick, webcam en microfoon by Paker"
LangString T_WELCOME ${LANG_DUTCH} "Telefoon als USB-stick, webcam en microfoon by Paker"
LangString APPTITLE ${LANG_CZECH} "Telefon jako flash disk, kamera a mikrofon by Paker"
LangString T_WELCOME ${LANG_CZECH} "Telefon jako flash disk, kamera a mikrofon by Paker"
LangString APPTITLE ${LANG_SLOVAK} "Telefón ako USB kľúč, kamera a mikrofón by Paker"
LangString T_WELCOME ${LANG_SLOVAK} "Telefón ako USB kľúč, kamera a mikrofón by Paker"
LangString APPTITLE ${LANG_UKRAINIAN} "Телефон як флешка, камера й мікрофон by Paker"
LangString T_WELCOME ${LANG_UKRAINIAN} "Телефон як флешка, камера й мікрофон by Paker"
LangString APPTITLE ${LANG_RUSSIAN} "Телефон как флешка, камера и микрофон by Paker"
LangString T_WELCOME ${LANG_RUSSIAN} "Телефон как флешка, камера и микрофон by Paker"
LangString APPTITLE ${LANG_TURKISH} "Telefon: USB Bellek, Kamera ve Mikrofon by Paker"
LangString T_WELCOME ${LANG_TURKISH} "Telefon: USB Bellek, Kamera ve Mikrofon by Paker"
LangString APPTITLE ${LANG_SIMPCHINESE} "手机变U盘、摄像头和麦克风 by Paker"
LangString T_WELCOME ${LANG_SIMPCHINESE} "手机变U盘、摄像头和麦克风 by Paker"

; Uruchomienie programu na koncie użytkownika (bez uprawnień administratora) – przez Eksploratora.
Function RunAsUser
  Exec '"$WINDIR\explorer.exe" "$INSTDIR\${EXE}"'
FunctionEnd

Var FinImg
Function FinishImgShow
  InitPluginsDir
  File "/oname=$PLUGINSDIR\fin.bmp" "welcome.bmp"
  ${NSD_SetStretchedImage} $mui.FinishPage.Image "$PLUGINSDIR\fin.bmp" $FinImg
FunctionEnd

!macro CamAway ARCH
  ${If} ${FileExists} "$INSTDIR\resources\cam\${ARCH}\softcam.dll"
    GetTempFileName $1 "$INSTDIR\resources\cam\${ARCH}"
    Delete "$1"
    Rename "$INSTDIR\resources\cam\${ARCH}\softcam.dll" "$1"
    Delete /REBOOTOK "$1"
  ${EndIf}
!macroend

Section "Program" SecMain
  SectionIn RO
  SetShellVarContext all
  nsExec::Exec 'taskkill /im "${EXE}"'
  Sleep 1500
  nsExec::Exec 'taskkill /im "${EXE}" /f'
  nsExec::Exec 'taskkill /im "paker-rclone.exe" /f'
  nsExec::Exec 'taskkill /im "paker-scrcpy.exe" /f'
  nsExec::Exec 'taskkill /im "paker-adb.exe" /f'
  nsExec::Exec 'taskkill /im "PakerCam.exe" /f'
  nsExec::Exec 'taskkill /im "PakerKeys.exe" /f'
  nsExec::Exec 'taskkill /im "PakerPad.exe" /f'
  nsExec::Exec 'taskkill /im "PakerScreen.exe" /f'
  Sleep 400
  ${GetFileName} "$INSTDIR" $0
  ${If} $0 != "Phone as USB Drive by Paker"
    StrCpy $INSTDIR "$INSTDIR\Phone as USB Drive by Paker"
  ${EndIf}
  ; stara kamera może być otwarta w innym programie: odsuwamy plik, zniknie po ponownym uruchomieniu
  !insertmacro CamAway x64
  !insertmacro CamAway x86
  SetOutPath "$INSTDIR"
  File /r /x "*.pdb" "${SRCDIR}\*.*"
  File "license.txt"
  WriteUninstaller "$INSTDIR\Odinstaluj.exe"

  WriteRegStr HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}" "" "$INSTDIR\${EXE}"
  Delete "$SMPROGRAMS\Phone as USB Drive, Webcam and Mic by Paker.lnk"
  Delete "$SMPROGRAMS\Telefon jako Pendrive, Kamera i Mikrofon by Paker.lnk"
  Delete "$SMPROGRAMS\Handy als USB-Stick, Webcam und Mikrofon by Paker.lnk"
  Delete "$SMPROGRAMS\Téléphone clé USB, webcam et micro by Paker.lnk"
  Delete "$SMPROGRAMS\Móvil como USB, cámara web y micrófono by Paker.lnk"
  Delete "$SMPROGRAMS\Telefono come chiavetta, webcam e microfono by Paker.lnk"
  Delete "$SMPROGRAMS\Telemóvel como pen USB, webcam e microfone by Paker.lnk"
  Delete "$SMPROGRAMS\Telefoon als USB-stick, webcam en microfoon by Paker.lnk"
  Delete "$SMPROGRAMS\Telefon jako flash disk, kamera a mikrofon by Paker.lnk"
  Delete "$SMPROGRAMS\Telefón ako USB kľúč, kamera a mikrofón by Paker.lnk"
  Delete "$SMPROGRAMS\Телефон як флешка, камера й мікрофон by Paker.lnk"
  Delete "$SMPROGRAMS\Телефон как флешка, камера и микрофон by Paker.lnk"
  Delete "$SMPROGRAMS\Telefon: USB Bellek, Kamera ve Mikrofon by Paker.lnk"
  Delete "$SMPROGRAMS\手机变U盘、摄像头和麦克风 by Paker.lnk"
  CreateShortCut "$SMPROGRAMS\$(APPTITLE).lnk" "$INSTDIR\${EXE}" "" "$INSTDIR\${EXE}" 0 SW_SHOWNORMAL "" "$(M_SHORTCUT)"

  ; składnik dysku (WinFsp) – tylko gdy go jeszcze nie ma
  ReadRegStr $0 HKLM "SOFTWARE\WOW6432Node\WinFsp" "InstallDir"
  ${If} $0 == ""
    nsExec::Exec 'msiexec /i "$INSTDIR\resources\winfsp.msi" /qn /norestart INSTALLLEVEL=1000'
  ${EndIf}

  ; kamera dla programów 64- i 32-bitowych
  nsExec::Exec '"$WINDIR\Sysnative\regsvr32.exe" /s "$INSTDIR\resources\cam\x64\softcam.dll"'
  nsExec::Exec '"$WINDIR\SysWOW64\regsvr32.exe" /s "$INSTDIR\resources\cam\x86\softcam.dll"'

  ; zapora: słuchanie w przeglądarce i odpowiedzi telefonów, tylko z tej samej sieci
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Phone as USB Drive by Paker"'
  nsExec::Exec 'netsh advfirewall firewall add rule name="Phone as USB Drive by Paker" dir=in action=allow program="$INSTDIR\${EXE}" enable=yes profile=any remoteip=localsubnet'

  WriteRegStr HKLM "${UNINSTKEY}" "DisplayName" "$(APPTITLE)"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayIcon" "$INSTDIR\${EXE},0"
  WriteRegStr HKLM "${UNINSTKEY}" "DisplayVersion" "${VERSION}"
  WriteRegStr HKLM "${UNINSTKEY}" "Publisher" "pakersoft.com"
  WriteRegStr HKLM "${UNINSTKEY}" "InstallLocation" "$INSTDIR"
  WriteRegStr HKLM "${UNINSTKEY}" "UninstallString" '"$INSTDIR\Odinstaluj.exe"'
  WriteRegStr HKLM "${UNINSTKEY}" "QuietUninstallString" '"$INSTDIR\Odinstaluj.exe" /S'
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoModify" 1
  WriteRegDWORD HKLM "${UNINSTKEY}" "NoRepair" 1
  ${GetSize} "$INSTDIR" "/S=0K" $0 $1 $2
  WriteRegDWORD HKLM "${UNINSTKEY}" "EstimatedSize" "$0"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd

Function .onInstSuccess
  ${GetParameters} $R0
  ClearErrors
  ${GetOptions} $R0 "/RUN" $R1
  ${IfNot} ${Errors}
    Exec '"$WINDIR\explorer.exe" "$INSTDIR\${EXE}"'
  ${EndIf}
FunctionEnd

Function .onInit
  Call LangParse
  ${IfNot} ${RunningX64}
    MessageBox MB_ICONSTOP "$(M_X64)"
    Abort
  ${EndIf}
  SetRegView 64
FunctionEnd

Function un.onInit
  !insertmacro MUI_UNGETLANGUAGE
  SetRegView 64
FunctionEnd

Section "Uninstall"
  SetShellVarContext all
  nsExec::Exec 'taskkill /im "${EXE}"'
  Sleep 1500
  nsExec::Exec 'taskkill /im "${EXE}" /f'
  nsExec::Exec 'taskkill /im "paker-rclone.exe" /f'
  nsExec::Exec 'taskkill /im "paker-scrcpy.exe" /f'
  nsExec::Exec 'taskkill /im "paker-adb.exe" /f'
  nsExec::Exec 'taskkill /im "PakerCam.exe" /f'
  nsExec::Exec 'taskkill /im "PakerKeys.exe" /f'
  nsExec::Exec 'taskkill /im "PakerPad.exe" /f'
  nsExec::Exec 'taskkill /im "PakerScreen.exe" /f'
  Sleep 300
  nsExec::Exec 'netsh advfirewall firewall delete rule name="Phone as USB Drive by Paker"'
  DeleteRegKey HKLM "Software\Microsoft\Windows\CurrentVersion\App Paths\${EXE}"
  DeleteRegKey HKLM "Software\Paker\PhoneLink"
  ; sterowniki drugiego monitora i pada, ale tylko zainstalowane przez ten program
  nsExec::Exec '"$INSTDIR\resources\keys\PakerScreen.exe" remove'
  nsExec::Exec '"$WINDIR\Sysnative\regsvr32.exe" /u /s "$INSTDIR\resources\cam\x64\softcam.dll"'
  nsExec::Exec '"$WINDIR\SysWOW64\regsvr32.exe" /u /s "$INSTDIR\resources\cam\x86\softcam.dll"'
  !insertmacro PakerUsunSkroty "$INSTDIR\${EXE}" all
  Delete "$SMPROGRAMS\Phone as USB Drive, Webcam and Mic by Paker.lnk"
  Delete "$SMPROGRAMS\Telefon jako Pendrive, Kamera i Mikrofon by Paker.lnk"
  Delete "$SMPROGRAMS\Handy als USB-Stick, Webcam und Mikrofon by Paker.lnk"
  Delete "$SMPROGRAMS\Téléphone clé USB, webcam et micro by Paker.lnk"
  Delete "$SMPROGRAMS\Móvil como USB, cámara web y micrófono by Paker.lnk"
  Delete "$SMPROGRAMS\Telefono come chiavetta, webcam e microfono by Paker.lnk"
  Delete "$SMPROGRAMS\Telemóvel como pen USB, webcam e microfone by Paker.lnk"
  Delete "$SMPROGRAMS\Telefoon als USB-stick, webcam en microfoon by Paker.lnk"
  Delete "$SMPROGRAMS\Telefon jako flash disk, kamera a mikrofon by Paker.lnk"
  Delete "$SMPROGRAMS\Telefón ako USB kľúč, kamera a mikrofón by Paker.lnk"
  Delete "$SMPROGRAMS\Телефон як флешка, камера й мікрофон by Paker.lnk"
  Delete "$SMPROGRAMS\Телефон как флешка, камера и микрофон by Paker.lnk"
  Delete "$SMPROGRAMS\Telefon: USB Bellek, Kamera ve Mikrofon by Paker.lnk"
  Delete "$SMPROGRAMS\手机变U盘、摄像头和麦克风 by Paker.lnk"
  ${un.GetFileName} "$INSTDIR" $0
  ${If} $0 == "Phone as USB Drive by Paker"
    RMDir /r /REBOOTOK "$INSTDIR"
  ${Else}
    Delete "$INSTDIR\${EXE}"
    Delete "$INSTDIR\Odinstaluj.exe"
    RMDir "$INSTDIR"
  ${EndIf}
  DeleteRegKey HKLM "${UNINSTKEY}"
  System::Call 'shell32::SHChangeNotify(i 0x08000000, i 0, p 0, p 0)'
SectionEnd
