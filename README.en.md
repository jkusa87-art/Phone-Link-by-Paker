# Phone as USB Drive, Webcam and Mic by Paker

[Polski](README.md)

Your Android phone replaces a USB drive, webcam, microphone and speaker for a Windows computer. It works over Wi-Fi in the same network or a USB cable, without a cloud and without an account. **Test version.**

| Feature | What it does |
|---|---|
| USB drive | phone storage and SD card appear as a drive in File Explorer (read-only mode available) |
| Camera | front or rear phone camera as “Paker Phone Camera” in Teams, Zoom, OBS and browsers; rotate, mirror, torch, photos |
| Microphone | the phone microphone; for other programs to see it, install the free [VB-CABLE](https://vb-audio.com/Cable/) |
| Speaker | computer sound on the phone, or in a browser on other devices |
| Touchpad, keyboard, remote | mouse, typing and shortcuts from the phone, slides (also with the volume buttons), timer, volume and playback |
| Shared clipboard | copy text on one device, paste it on the other |
| Scanner | documents as PDF (straightened, shadows removed) and QR/barcodes sent to the computer |

## How to start
1. Install `Phone-Link-Windows.exe` on the computer and `Phone-Link-Android.apk` on the phone (or both with Paker App Manager).
2. On the phone turn on “Share the phone” and the features you need.
3. On the computer choose the phone and compare the 6 digits on both screens.

USB cable: turn on USB debugging in the phone’s Developer options, or USB tethering.

## Security
- The phone and the computer talk directly over TLS. During pairing the computer remembers the phone’s certificate fingerprint and refuses any other.
- The 6 digits depend on the certificate each side really saw, so someone in the middle produces different digits.
- Every feature can be switched off on the phone, and a computer can be removed from the list at any time.
- Listening in a browser uses plain HTTP with a random address, so use it only in a network you trust.

- Control from the phone, the shared clipboard and typing of codes are off by default and are turned on at the computer. Text marked private by password managers is not sent.

## Limits
- The phone cannot control windows running as administrator or the Windows permission prompt.
- Android lets a program read the clipboard only while it is open on the phone.
- Windows needs a virtual audio cable to show the phone microphone to other programs.
- The built-in Windows Camera app may not list the camera; programs that use DirectShow (Teams, Zoom, OBS, browsers) do.
- The drive works inside Windows only: you cannot boot from it or plug it into a TV.

License: GNU GPL v3. [Privacy](PRIVACY.md) · [Components](NOTICE.md) · pakersoft@gmail.com · [pakersoft.com](https://pakersoft.com/?app=phone-link)
