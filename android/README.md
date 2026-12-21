# Alchemy Gezondheid (Android)

Klein hulpappje: leest weegschaal (Renpho via Health Connect), stappen en trainingen
uit Health Connect en stuurt die versleuteld naar Alchemy (`/api/health-connect/readings`).

## Bouwen

```
cd android
gradle --no-daemon :app:assembleRelease
cp app/build/outputs/apk/release/app-release.apk ../public/downloads/alchemy-gezondheid.apk
```

- Nodig: JDK 21, Android SDK (platform 36, build-tools 36), Gradle 8.14.
- `local.properties` met `sdk.dir=...` (niet in git).
- Ondertekenen: `signing.properties` (niet in git) met `storeFile`, `storePassword`,
  `keyAlias=alchemy`, `keyPassword`. De sleutel staat als back-up in Render
  (`ANDROID_SIGNING_KEYSTORE_B64`, `ANDROID_SIGNING_PASSWORD`). Altijd dezelfde sleutel
  gebruiken, anders kan een update niet over de oude versie heen.
- Bij een nieuwe versie: `versionCode` in `app/build.gradle.kts` ophogen.
