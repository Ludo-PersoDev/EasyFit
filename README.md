# EasyFit

Suivi de musculation et de cardio. Vue 3, Vite et Tailwind, base Supabase.

Le même code donne deux versions :

- **le site (PWA)**, publié par Vercel à chaque mise à jour de `main` ;
- **l'app Android**, emballée avec Capacitor (dossier `android/`). Elle ajoute le GPS, les minuteurs et les alertes écran éteint.

## Développement

Fichier `.env` à la racine : `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY`.

```sh
npm install
npm run dev
```

## App Android

Il faut Node 24 ou plus, un JDK 21 et le SDK Android 37.

1. Augmenter `versionCode` et `versionName` dans `android/app/build.gradle`.
2. Copier la clé de signature `easyfit.jks` et `keystore.properties` dans `android/`. Ces fichiers ne vont jamais dans le dépôt, qui est public. Sans la même clé, le téléphone refuse la mise à jour et il faut désinstaller l'app.
3. Compiler :

```sh
npm run android:sync
cd android
./gradlew assembleRelease
```

4. Renommer `android/app/build/outputs/apk/release/app-release.apk` en `EasyFit.apk` et le joindre à une nouvelle version (Release) GitHub. Le bouton de téléchargement du site pointe vers la dernière. L'étiquette doit être `v` suivi du `versionName` (par exemple `v1.2`) : les apps déjà installées la comparent à leur version pour proposer la mise à jour.

## Rappels de séance

Un seul appareil reçoit les rappels, celui où ils ont été activés en dernier (table `reminder_settings`).

- **App Android** : notifications programmées sur le téléphone (`src/lib/appReminders.js`). Appeler `syncAppReminders()` après toute modification du planning.
- **Site (PWA)** : push web. Une tâche planifiée de la base appelle la fonction `send-reminders` quand un rappel est dû.

La fonction se déploie sans vérification de JWT. Elle crée les clés VAPID à son premier appel et les garde dans Vault. La clé publique est aussi dans `src/lib/webPush.js` : si la paire change, chaque navigateur doit réactiver ses rappels.
