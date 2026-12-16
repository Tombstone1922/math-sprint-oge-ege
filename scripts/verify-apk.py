"""Verify the actual signed package before it becomes an artifact or a release."""
import hashlib
import json
import re
import subprocess
import sys
import xml.etree.ElementTree as ET
import zipfile
from pathlib import Path

# Compatibility with the installed test APK apk-41. This is a public debug key.
CERT = "fac61745dc0903786fb9ede62a962b399f7348f0bb6f899b8332667591033b9c"
ANDROID = "{http://schemas.android.com/apk/res/android}"


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def verify(apk, plan):
    signer = subprocess.check_output(["apksigner", "verify", "--print-certs", apk], text=True)
    digests = re.findall(r"^Signer #\d+ certificate SHA-256 digest: (\w+)$", signer, re.M)
    require(digests == [CERT], "Unexpected signing certificate, cannot upgrade apk-41")
    manifest = ET.fromstring(subprocess.check_output(["apkanalyzer", "manifest", "print", apk]))
    require(manifest.get("package") == "com.tombstone1922.mathsprint", "Unexpected Android package")
    require(manifest.get(ANDROID + "versionCode") == str(plan["versionCode"]), "Wrong versionCode")
    meta = {item.get(ANDROID + "name"): item.get(ANDROID + "value")
            for item in manifest.findall("./application/meta-data")}
    with zipfile.ZipFile(apk) as archive:
        fingerprint = archive.read("assets/fingerprint").decode().strip()
        require(fingerprint == plan["runtimeVersion"], "APK runtime differs from planned OTA runtime")
    prefix = "expo.modules.updates."
    enabled = "projectId" in plan
    require(meta.get(prefix + "ENABLED") == str(enabled).lower(), "Wrong OTA setting")
    if enabled:
        require(meta.get(prefix + "EXPO_UPDATE_URL") == "https://u.expo.dev/" + plan["projectId"], "Wrong Expo URL")
        headers = json.loads(meta[prefix + "UPDATES_CONFIGURATION_REQUEST_HEADERS_KEY"])
        require(headers.get("expo-channel-name") == plan["channel"], "Wrong Expo channel")
        require(meta.get(prefix + "EXPO_UPDATES_CHECK_ON_LAUNCH") == "ERROR_RECOVERY_ONLY", "Wrong launch policy")
    print("Verified package, versionCode, apk-41 signer, fingerprint and OTA configuration")
    with apk.open("rb") as stream:
        checksum = hashlib.file_digest(stream, "sha256").hexdigest()
    apk.with_suffix(".apk.sha256").write_text(f"{checksum}  {apk.name}\n")
    print("APK SHA-256", checksum)


if __name__ == "__main__":
    verify(Path(sys.argv[1]), json.loads(Path(sys.argv[2]).read_text()))
