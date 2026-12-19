# MAXER MAXIMUM

Windows desktop application for collecting and preparing news from Telegram channels.

## Telegram connection

The application is designed to use the Telegram MTProto API with the user's own API ID and API Hash, not the Telegram Bot API. A user-authorized Telegram session is required in addition to those credentials. The session must be stored locally and protected; API credentials and session strings must never be committed to the repository or written to logs.

The account can read only channels and messages available to that account. The application must respect Telegram access controls, rate limits, and terms.

## Planned workflow

1. Connect a Telegram account using API ID, API Hash, phone-number verification, and optional two-step verification.
2. Add Telegram channel links and collect new posts from accessible channels.
3. Filter political content, profanity, and unsupported personal-opinion material using transparent rules.
4. Rewrite retained posts in concise, professional language.
5. Detect near-duplicate stories across sources.
6. Find a separate, relevant image from an external source, recording its source and usage/licensing information.
7. Present the prepared text and image for review and copying.

## Development

- Electron + React + TypeScript
- GramJS (telegram package) for Telegram MTProto connectivity
- Windows x64 NSIS installer

Commands: npm install, npm run dev, npm run build, npm run dist:win.

The repository is under initial development; this commit is the desktop shell, not a finished release.

## Current implementation

- Telegram MTProto API credentials are stored with Windows `safeStorage` encryption.
- Login flow supports phone verification code and Telegram two-step password.
- The user session is encrypted and saved in the application user-data directory.
- Add/remove public Telegram channel sources and manually import recent text posts (up to 30 per channel per sync).
- Windows CI builds the NSIS installer and publishes the `.exe` as a workflow artifact.

This is an early development build. Content filtering, rewriting, semantic duplicate detection, image sourcing, and in-app updates are not implemented yet.
