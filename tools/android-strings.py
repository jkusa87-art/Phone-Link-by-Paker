#!/usr/bin/env python3
"""Tworzy android/app/src/main/res/values*/strings.xml (14 języków)."""
import json, os
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NAMES = json.load(open(os.path.join(ROOT, 'i18n', 'names.json'), encoding='utf-8'))
L = ['en', 'pl', 'de', 'fr', 'es', 'it', 'pt', 'nl', 'cs', 'sk', 'uk', 'ru', 'tr', 'zh']
S = {
 'ch_run': 'Phone sharing|Udostępnianie telefonu|Handyfreigabe|Partage du téléphone|Uso compartido del móvil|Condivisione del telefono|Partilha do telemóvel|Telefoon delen|Sdílení telefonu|Zdieľanie telefónu|Доступ до телефона|Доступ к телефону|Telefon paylaşımı|手机共享',
 'ch_pair': 'New computers|Nowe komputery|Neue Computer|Nouveaux ordinateurs|Ordenadores nuevos|Nuovi computer|Novos computadores|Nieuwe computers|Nové počítače|Nové počítače|Нові комп’ютери|Новые компьютеры|Yeni bilgisayarlar|新电脑',
 'n_on': 'Ready for your computer|Gotowy na połączenie z komputerem|Bereit für Ihren Computer|Prêt pour votre ordinateur|Listo para tu ordenador|Pronto per il computer|Pronto para o computador|Klaar voor uw computer|Připraveno pro počítač|Pripravené pre počítač|Готово до під’єднання комп’ютера|Готово к подключению компьютера|Bilgisayarınız için hazır|已准备好连接电脑',
 'n_use': 'In use by %1$s|Używa: %1$s|Genutzt von %1$s|Utilisé par %1$s|En uso por %1$s|In uso da %1$s|Em uso por %1$s|In gebruik door %1$s|Používá: %1$s|Používa: %1$s|Використовує: %1$s|Использует: %1$s|Kullanan: %1$s|正在使用：%1$s',
 'n_pair': '“%1$s” wants to connect – tap to answer|„%1$s” chce się połączyć – dotknij, aby odpowiedzieć|„%1$s“ möchte sich verbinden – zum Antworten tippen|« %1$s » veut se connecter – touchez pour répondre|«%1$s» quiere conectarse: toca para responder|«%1$s» vuole collegarsi: tocca per rispondere|«%1$s» quer ligar-se – toque para responder|“%1$s” wil verbinden – tik om te antwoorden|„%1$s“ se chce připojit – klepnutím odpovězte|„%1$s“ sa chce pripojiť – ťuknutím odpovedzte|«%1$s» хоче під’єднатися – торкніться, щоб відповісти|«%1$s» хочет подключиться – нажмите, чтобы ответить|“%1$s” bağlanmak istiyor – yanıtlamak için dokunun|“%1$s”请求连接，点按以回应',
 'n_screen': 'Tap to show the screen of “%1$s”|Dotknij, żeby pokazać ekran komputera „%1$s”|Tippen, um den Bildschirm von „%1$s“ zu zeigen|Touchez pour afficher l’écran de « %1$s »|Toca para mostrar la pantalla de «%1$s»|Tocca per mostrare lo schermo di «%1$s»|Toque para mostrar o ecrã de «%1$s»|Tik om het scherm van “%1$s” te tonen|Klepnutím zobrazíte obrazovku počítače „%1$s“|Ťuknutím zobrazíte obrazovku počítača „%1$s“|Торкніться, щоб показати екран «%1$s»|Нажмите, чтобы показать экран «%1$s»|“%1$s” ekranını göstermek için dokunun|点按以显示“%1$s”的屏幕',
 'again': 'Press back again to stop|Naciśnij wstecz jeszcze raz, żeby zakończyć|Zum Beenden noch einmal Zurück drücken|Appuyez encore sur Retour pour arrêter|Pulsa atrás otra vez para terminar|Premi di nuovo Indietro per terminare|Prima Voltar outra vez para terminar|Druk nogmaals op Terug om te stoppen|Pro ukončení stiskněte znovu Zpět|Na ukončenie stlačte znova Späť|Натисніть «Назад» ще раз, щоб завершити|Нажмите «Назад» ещё раз, чтобы завершить|Bitirmek için tekrar geri tuşuna basın|再按一次返回即可结束',
 'n_stop': 'Turn off|Wyłącz|Ausschalten|Désactiver|Desactivar|Disattiva|Desligar|Uitschakelen|Vypnout|Vypnúť|Вимкнути|Выключить|Kapat|关闭',
 'sd': 'SD card|Karta SD|SD-Karte|Carte SD|Tarjeta SD|Scheda SD|Cartão SD|SD-kaart|Karta SD|Karta SD|Карта SD|Карта SD|SD kart|SD 卡',
}
S = {k: v.split('|') for k, v in S.items()}
for k, v in S.items(): assert len(v) == 14, k
def esc(s): return s.replace('&', '&amp;').replace('<', '&lt;').replace("'", "\\'").replace('"', '\\"')
for i, l in enumerate(L):
    d = os.path.join(ROOT, 'android/app/src/main/res', 'values' if l == 'en' else 'values-' + l); os.makedirs(d, exist_ok=True)
    rows = [f'    <string name="app_name">{esc(NAMES[l])}</string>'] + [f'    <string name="{k}">{esc(v[i])}</string>' for k, v in S.items()]
    open(os.path.join(d, 'strings.xml'), 'w', encoding='utf-8').write('<?xml version="1.0" encoding="utf-8"?>\n<resources>\n' + '\n'.join(rows) + '\n</resources>\n')
print('ok')
