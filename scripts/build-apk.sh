#!/usr/bin/env bash
# Builds tablet/maverick.apk from web/ and android/ using only the Android SDK tools.
# Needs: ANDROID_HOME (platform 34, build-tools 35.0.0), JDK 17+, and the signing key:
#   KEYSTORE=/path/to/maverick.keystore KEYSTORE_PASS=... scripts/build-apk.sh
# Always sign with the same key, or the tablet will refuse to update over the old copy.
set -euo pipefail
cd "$(dirname "$0")/.."
: "${ANDROID_HOME:?set ANDROID_HOME}" "${KEYSTORE:?set KEYSTORE}" "${KEYSTORE_PASS:?set KEYSTORE_PASS}"
export KEYSTORE_PASS
BT=$ANDROID_HOME/build-tools/35.0.0; JAR=$ANDROID_HOME/platforms/android-34/android.jar
NAME=$(sed -n "s/.*APP_VERSION = '\(.*\)'.*/\1/p" web/js/version.js)
IFS=. read -r A B C <<<"$NAME"; CODE=$((A * 10000 + B * 100 + C))
OUT=$(mktemp -d); trap 'rm -rf "$OUT"' EXIT; mkdir -p tablet "$OUT/classes"
"$BT/aapt2" compile --dir android/res -o "$OUT/res.zip"
"$BT/aapt2" link -o "$OUT/base.apk" -I "$JAR" --manifest android/AndroidManifest.xml -A web \
  --min-sdk-version 24 --target-sdk-version 34 --version-code "$CODE" --version-name "$NAME" "$OUT/res.zip"
javac -nowarn -Xlint:-options --release 8 -cp "$JAR" -d "$OUT/classes" $(find android/java -name '*.java')
"$BT/d8" --release --lib "$JAR" --min-api 24 --output "$OUT" $(find "$OUT/classes" -name '*.class')
(cd "$OUT" && zip -qj base.apk classes.dex)
"$BT/zipalign" -f 4 "$OUT/base.apk" "$OUT/aligned.apk"
"$BT/apksigner" sign --ks "$KEYSTORE" --ks-pass env:KEYSTORE_PASS --out tablet/maverick.apk "$OUT/aligned.apk"
rm -f tablet/maverick.apk.idsig
"$BT/apksigner" verify --min-sdk-version 24 tablet/maverick.apk
echo "Built tablet/maverick.apk version $NAME ($CODE)"
