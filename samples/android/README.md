# Sample Android app

Minimal app that displays a VectorDrawable produced by Pathshift (`app/src/main/res/drawable/nested_clip_vector.xml`).

```bash
# from this directory, with Android SDK + Gradle installed
gradle :app:assembleDebug
```

Or compile just the drawable:

```bash
aapt2 compile -o /tmp/sample.zip app/src/main/res/drawable/nested_clip_vector.xml
```

Replace that XML with an export from the editor (`Export → Vector XML` or unzip an AVD into `res/`).

## Compare an exported animation with the editor

From the repository root, run the browser test to import an SVG, author a position animation, save three editor preview frames, and download the actual Animated Vector ZIP.

```bash
pnpm build
pnpm exec playwright test importedMotion --project=desktop --output=/tmp/pathshift-parity
python3 samples/android/parity/verify.py /tmp/pathshift-parity/*-desktop --serial emulator-5554
```

Set `ANDROID_HOME` to your SDK, put JDK tools on your path, and substitute your test device serial from `adb devices`. Use API 33 or newer with the animator duration scale enabled. The script builds a temporary APK from the downloaded resources, renders the drawable on Android, and removes the APK afterward. Native PNGs are saved beside the browser PNGs. The comparison fails above 2% mean premultiplied channel error across pixels painted by either renderer.
