# Telefon jako Pendrive, Kamera i Mikrofon by Paker

[English](README.en.md)

Telefon z Androidem zastąpi pendrive, kamerę, mikrofon i głośnik komputera z Windows. Działa przez Wi-Fi w tej samej sieci albo kabel USB, bez chmury i konta. **Wersja testowa.**

| Funkcja | Co robi |
|---|---|
| Pendrive | pamięć telefonu i karta SD jako dysk w Eksploratorze plików (można pozwolić tylko na odczyt) |
| Kamera | przednia lub tylna kamera telefonu jako „Paker Phone Camera” w Teams, Zoom, OBS i przeglądarkach; obrót, lustro, latarka, zdjęcia |
| Mikrofon | mikrofon telefonu; żeby widziały go inne programy, trzeba zainstalować darmowy [VB-CABLE](https://vb-audio.com/Cable/) |
| Głośnik | dźwięk komputera w telefonie albo w przeglądarce na innych urządzeniach |
| Gładzik, klawiatura, pilot | mysz, pisanie i skróty z telefonu, zmiana slajdów (także przyciskami głośności), stoper, głośność i odtwarzanie |
| Drugi monitor | telefon jako dodatkowy monitor albo kopia ekranu; dotyk steruje myszą |
| Pad do gier | telefon jako pad Xbox 360 albo pad udający klawiaturę |
| Wspólny schowek | tekst skopiowany na jednym urządzeniu wklejasz na drugim |
| Skaner | dokumenty jako PDF (prostowanie, usuwanie cieni) i kody QR/kreskowe na komputer |

## Jak zacząć
1. Zainstaluj `Phone-Link-Windows.exe` na komputerze i `Phone-Link-Android.apk` na telefonie (albo oba przez Menedżera Paker).
2. Na telefonie włącz „Udostępniaj telefon” i potrzebne funkcje.
3. Na komputerze wybierz telefon i porównaj 6 cyfr na obu ekranach.

Kabel USB: włącz w telefonie debugowanie USB (Opcje programisty) albo tethering USB.

## Bezpieczeństwo
- Telefon i komputer rozmawiają wprost ze sobą, szyfrowanym połączeniem TLS. Przy parowaniu komputer zapamiętuje odcisk certyfikatu telefonu i nie łączy się z żadnym innym.
- Cyfry zależą od certyfikatu, który każda strona naprawdę zobaczyła, więc ktoś pośrodku da inne cyfry.
- Każdą funkcję można wyłączyć na telefonie, a komputer usunąć z listy w każdej chwili.
- Słuchanie w przeglądarce idzie zwykłym HTTP pod losowym adresem, więc włączaj je tylko w zaufanej sieci.

- Sterowanie z telefonu, wspólny schowek i wpisywanie kodów są domyślnie wyłączone; włącza się je na komputerze. Haseł oznaczonych przez menedżery haseł schowek nie wysyła.

## Sterowniki
Drugi monitor i pad Xbox potrzebują sterowników. Program instaluje je dopiero po kliknięciu „Zainstaluj sterownik” i zgodzie w Windows, a przy odinstalowaniu usuwa te, które sam dodał. Kopia ekranu i pad udający klawiaturę działają bez sterowników.
- Drugi monitor: Virtual Display Driver, podpisany przez SignPath Foundation.
- Pad: ViGEmBus, podpisany przez Microsoft; autor zakończył jego rozwój w 2023 roku.

## Ograniczenia
- Filmy z serwisów z ochroną obrazu mogą być na telefonie czarne.
- Niektóre gry sieciowe z ochroną przed oszustami nie przyjmują wirtualnych padów.
- Telefon nie steruje oknami uruchomionymi jako administrator ani oknem zgody systemu Windows.
- Android pozwala czytać schowek tylko wtedy, gdy program jest otwarty na telefonie.
- Windows potrzebuje wirtualnego kabla audio, żeby pokazać mikrofon telefonu innym programom.
- Wbudowana aplikacja Aparat w Windows może nie pokazywać tej kamery; widzą ją programy używające DirectShow (Teams, Zoom, OBS, przeglądarki).
- Dysk działa tylko w Windows: nie uruchomisz z niego komputera ani nie podłączysz go do telewizora.

## Budowanie
- Wspólny interfejs: `shared/`, kopiuje go `./sync.sh`. Tłumaczenia: `i18n/*.txt` → `python3 tools/gen-i18n.py`; teksty Androida: `tools/android-strings.py`; instalator: `tools/gen-nsi.py`; ikona: `art/icon.py`.
- Android: `cd android && gradle assembleDebug`. Komputer: `desktop/helper/parts.ps1`, `desktop/helper/build-cam.ps1`, potem `cd desktop && npm install && npm run dist:win`.
- Testy: `tests/build-fake.sh && node tests/link.test.js && node tests/tools.test.js`; w Actions także instalacja na Windows i emulator Androida.
- Wydanie: wersja w `desktop/package.json`, opis w `ZMIANY.md`, najpierw gałąź `podpis-phone-link-vX.Y.Z` w Radio-by-Paker (podpis wspólnym kluczem), potem `wydaj-vX.Y.Z` tutaj, z tego samego commita.

Licencja: GNU GPL v3. [Prywatność](PRIVACY.md) · [Składniki](NOTICE.md) · pakersoft@gmail.com · [pakersoft.com](https://pakersoft.com/?app=phone-link)
