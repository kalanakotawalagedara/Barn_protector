# Building an Android APK for Barn Protector

Because AI Studio runs in a web (Node.js) container without the Android SDK/Gradle toolchain, the `.apk` file is compiled outside this container from the built `dist/` web bundle or the live PWA URL.

## Option 1 — Easiest (2 minutes, no Android Studio needed): PWABuilder
1. Publish this app in AI Studio to get your public `https://` URL.
2. Open [https://www.pwabuilder.com](https://www.pwabuilder.com) and paste your app URL.
3. Click **Package for stores → Android → Generate Package**.
4. Download the zip containing the signed `.apk` (for direct install) and `.aab` (for Google Play).

## Option 2 — Local Capacitor APK (full native control)
Run these commands on a computer with **Node.js 22** and **Android Studio**:

```bash
npm install
npm run build
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap add android
npx cap sync android
npx cap open android
```

In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.
The installable file will be created at:
`android/app/build/outputs/apk/debug/app-debug.apk`

## Option 3 — Automatic GitHub Actions APK Build
This repository includes `.github/workflows/android-apk.yml`.
Push this repo to GitHub, open the **Actions** tab, run **Build Android APK**, and download the `barn-protector-debug-apk` artifact.
