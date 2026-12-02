"""Build a temporary instrumentation APK from the browser test's actual AVD download."""
import argparse
import base64
from pathlib import Path
import os
import shutil
import subprocess
import tempfile
import zipfile

parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument("fixture", type=Path, help="Playwright output directory containing signal.zip and preview PNGs")
parser.add_argument("--serial", required=True, help="Android emulator or test device serial (API 33+)")
args = parser.parse_args()
sdk = Path(os.environ["ANDROID_HOME"])
tools = max((p for p in (sdk / "build-tools").iterdir() if all(part.isdigit() for part in p.name.split("."))),
            key=lambda p: tuple(map(int, p.name.split("."))))
platform = max((p for p in (sdk / "platforms").glob("android-*") if p.name[8:].isdigit()), key=lambda p: int(p.name[8:]))
jar = platform / "android.jar"
adb = [sdk / "platform-tools/adb", "-s", args.serial]
package = "dev.pathshift.parity"
source = Path(__file__).with_name("CompareAnimation.java").resolve()

def run(*cmd, **kwargs):
    return subprocess.run(cmd, check=True, **kwargs)

with tempfile.TemporaryDirectory(prefix="pathshift-android-") as temp:
    work = Path(temp)
    for folder in ["res", "assets", "classes", "dex"]:
        (work / folder).mkdir()
    with zipfile.ZipFile(args.fixture / "signal.zip") as archive:
        for name in archive.namelist():
            entry = Path(name)
            if len(entry.parts) == 3 and entry.parts[0] == "res" and entry.parts[1] in {"drawable", "animator", "interpolator", "anim"} and entry.suffix == ".xml":
                target = work / entry
                target.parent.mkdir(exist_ok=True)
                target.write_bytes(archive.read(name))
    for ms in [0, 500, 1000]:
        shutil.copy(args.fixture / f"preview-{ms}.png", work / "assets")
    manifest = work / "AndroidManifest.xml"
    manifest.write_text(f'''<manifest xmlns:android="http://schemas.android.com/apk/res/android" package="{package}">
        <uses-sdk android:minSdkVersion="33" android:targetSdkVersion="35"/>
        <application android:debuggable="true"/>
        <instrumentation android:name=".CompareAnimation" android:targetPackage="{package}"/>
    </manifest>''')
    run(tools / "aapt2", "compile", "--dir", work / "res", "-o", work / "resources.zip")
    apk = work / "parity.apk"
    run(tools / "aapt2", "link", "-I", jar, "-A", work / "assets", "--manifest", manifest, "-o", apk, work / "resources.zip")
    run("javac", "--release", "8", "-classpath", jar, "-d", work / "classes", source)
    run(tools / "d8", "--lib", jar, "--min-api", "33", "--output", work / "dex", *sorted((work / "classes").rglob("*.class")))
    with zipfile.ZipFile(apk, "a") as archive:
        archive.write(work / "dex/classes.dex", "classes.dex")
    key = work / "test.jks"
    run("keytool", "-genkeypair", "-keystore", key, "-storepass", "android", "-keypass", "android", "-alias", "test", "-keyalg", "RSA", "-dname", "CN=Pathshift parity", "-validity", "2")
    run(tools / "apksigner", "sign", "--ks", key, "--ks-pass", "pass:android", apk)
    run(*adb, "install", "--no-incremental", "-t", apk)
    try:
        output = run(*adb, "shell", "am", "instrument", "-w", package + "/.CompareAnimation", capture_output=True, text=True, timeout=240).stdout
        for line in output.splitlines():
            if line.startswith("INSTRUMENTATION_RESULT: image-"):
                ms, encoded = line.removeprefix("INSTRUMENTATION_RESULT: image-").split("=", 1)
                if ms in {"0", "500", "1000"}:
                    (args.fixture / f"native-{ms}.png").write_bytes(base64.b64decode(encoded, validate=True))
            else:
                print(line)
        if "INSTRUMENTATION_CODE: -1" not in output or "failure=" in output:
            raise SystemExit("Android comparison failed")
    finally:
        run(*adb, "uninstall", package)
