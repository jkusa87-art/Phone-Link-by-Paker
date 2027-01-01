#!/bin/sh
# Kopiuje wspólny interfejs do aplikacji na Androida i programu na komputer
cd "$(dirname "$0")"
for d in desktop/app android/app/src/main/assets; do mkdir -p "$d"; cp shared/* "$d/"; done
cp NOTICE.md android/app/src/main/assets/
