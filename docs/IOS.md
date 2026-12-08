# Digifine CRM on iPhone

The iPhone app is the same code as the Android app (`mobile/`). Apple only allows iPhone apps to be
built on a Mac with Xcode, so the build happens on your Mac.

There are two ways to get it onto iPhones:

| | A. Your own iPhone (free) | B. The whole team (TestFlight) |
| --- | --- | --- |
| Needs | Mac + Xcode + free Apple ID | Apple Developer Program, $99/year, in Digifine's name |
| Who can install | iPhones plugged into your Mac | Anyone you invite by email, installs from the TestFlight app |
| How long it works | 7 days, then build again | 90 days per build; new builds anytime |
| Best for | Testing now | Rolling out to counsellors |

## A. Install on your own iPhone (free Apple ID)

1. Install **Xcode** from the Mac App Store (large download, ~15 GB). Open it once and accept the licence.
2. In Terminal:

```bash
sudo xcode-select -s /Applications/Xcode.app && xcodebuild -runFirstLaunch
```

```bash
brew install cocoapods
```

3. In Xcode: **Xcode → Settings → Accounts → +** → sign in with your Apple ID.
4. Connect the iPhone with a cable, unlock it, tap **Trust**.
5. Build and install:

```bash
cd ~/CRM_Andriod && git pull && cd mobile && npm install
```

```bash
npx expo prebuild --platform ios --clean && npx expo run:ios --device --configuration Release
```

   Pick your iPhone from the list. If it asks for a signing team, open the project with `xed ios`,
   select **DigifineCRM → Signing & Capabilities → Team → (your name) Personal Team**, then run the
   second command again. If Xcode says the bundle identifier is taken, change it to something unique,
   e.g. `in.digifine.crm.siddharth`, in the same screen.
6. On the iPhone, the first time: **Settings → Privacy & Security → Developer Mode → On** (restarts the phone),
   then **Settings → General → VPN & Device Management → your Apple ID → Trust**.
7. Open **Digifine CRM**, allow notifications, enter the server address (the `https://….trycloudflare.com`
   link or your permanent server) and sign in.

## B. TestFlight for the team (recommended for rollout)

1. Enrol at https://developer.apple.com/programs/ as an organization (needs a D-U-N-S number) or as an individual.
2. Create an Expo account at https://expo.dev (free) and run, in `mobile/`:

```bash
npx eas-cli@latest login
```

```bash
npx eas-cli@latest build --platform ios --profile production
```

```bash
npx eas-cli@latest submit --platform ios
```

   EAS builds in the cloud (no Xcode needed), creates the certificates, and uploads to App Store Connect.
3. In App Store Connect → TestFlight, add the team's emails. They install **TestFlight** from the App Store and accept the invite.

## What works the same as Android

Everything: Today queue, leads, lead screen, call (opens the iPhone dialer), WhatsApp (opens WhatsApp with
the message typed), visits and demos, enrolment, team, reports, users and access, notifications with sound
for reminders, inactivity alerts, export. Date and time pickers use the iPhone's wheel picker.

## Notes

- Reminders are scheduled on the phone, so they ring even when the app is closed. iOS checks for new
  server alerts in the background when it decides to (usually within an hour); instant alerts need push,
  which comes with the permanent server (set `ENABLE_IOS_PUSH=1` when building then, paid account only).
- iPhones only accept `https://` server addresses (the Cloudflare link is fine) or addresses on your own Wi-Fi.
