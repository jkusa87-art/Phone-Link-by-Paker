#!/bin/sh
# Buduje atrapę telefonu (rdzeń z aplikacji na Androida + tests/fake) do tests/fake.jar
cd "$(dirname "$0")/.."
SRC="android/app/src/main/java/io/github/jkusa87art/phonelink/core tests/fake"
if command -v kotlinc >/dev/null; then kotlinc $SRC -include-runtime -d tests/fake.jar 2>&1 | grep -v ^warning; else
  L=$(dirname "$(readlink -f "$(command -v gradle)")")/../lib
  java -cp "$L/*" org.jetbrains.kotlin.cli.jvm.K2JVMCompiler $SRC -no-stdlib -no-reflect -cp "$(ls $L/kotlin-stdlib-2*.jar | head -1)" -d tests/fake.jar 2>&1 | grep -E "error|\.kt:"
  cp "$(ls $L/kotlin-stdlib-2*.jar | head -1)" tests/kotlin-stdlib.jar
fi
test -s tests/fake.jar
