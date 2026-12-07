# react-native-quick-preview

[![npm](https://img.shields.io/npm/v/react-native-quick-preview.svg)](https://www.npmjs.com/package/react-native-quick-preview)
[![CI](https://github.com/Hashtagsmile/react-native-quick-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/Hashtagsmile/react-native-quick-preview/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)
[![PRs Welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)
[![Try it in Expo Snack](https://img.shields.io/badge/Expo_Snack-Try_it_live-4630EB?logo=expo&logoColor=white)](https://snack.expo.dev/@oliver.at.sellpy/react-native-quick-preview)

**The iOS long-press peek, on Android too.** Long-press an item and a preview grows out of it, with an optional context menu. It renders the same on iOS and Android, shows any React content, and works in Expo Go because there's no native code. Mount one `PreviewProvider`, then `present()` from a hook or a static handle.

**Why it exists:** the long-press peek and context menu are well served on iOS (Expo Router's `Link.Preview`, zeego, `react-native-ios-context-menu`, Bluesky's `@bsky.app/peek-menu`), but those are all iOS-only, and most preview a route rather than arbitrary content. This library covers what none of them do: *a peek with a context menu that renders any React node identically on iOS **and** Android, with no native module, presentable from anywhere, no router required.* See [Why use it](packages/react-native-quick-preview/README.md#why-use-it) for the comparison table, including when to reach for a native library instead.

This is the development monorepo. **If you just want to use the library, read the [package README](packages/react-native-quick-preview/README.md)** for installation, quick start and the full API. It's the same document you see on [npm](https://www.npmjs.com/package/react-native-quick-preview).

<p align="center">
  <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-quick-preview/main/demo-android.gif" width="31%" alt="Android — long-press a photo: the peek grows out of it with a context menu underneath" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-quick-preview/main/demo-feed.gif?v=2" alt="Social feed — long-press a photo to peek the post, tap to open" width="31%" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-quick-preview/main/demo-shop.gif?v=2" alt="Shop — long-press a product for a bottom-sheet quick-view" width="31%" />
</p>

<p align="center"><sub>Left: Android, peek + context menu. Middle and right: feed peek and shop bottom sheet.</sub></p>

<p align="center"><a href="https://snack.expo.dev/@oliver.at.sellpy/react-native-quick-preview"><b>▶ Try it live in your browser (Expo Snack)</b></a> — long-press a product for a quick look, tap to open it. Best on the iOS/Android tabs.</p>

## Repository layout

```
├── packages/
│   └── react-native-quick-preview/    # The published library
│       ├── src/
│       │   ├── index.ts               # Public exports
│       │   ├── context.tsx            # PreviewProvider + controller context
│       │   ├── QuickPreviewAPI.ts     # Static QuickPreview handle
│       │   ├── useQuickPreview.ts     # Hook
│       │   ├── types.ts               # Public types
│       │   ├── headless/              # Low-level headless component
│       │   ├── internal/              # Overlay, containers, action menu, backdrop, theme
│       │   └── addons/                # QuickPreviewPressable
│       └── lib/                       # Built by react-native-builder-bob (ESM + types), not committed
├── apps/
│   └── expo-quick-preview-example/    # Expo example app (Expo Router)
├── .github/workflows/                 # CI + release automation
└── CHANGELOG.md                       # Release history
```

## Development

Requires Node 22.22.2+ or 24.15+ (react-native-builder-bob, React Native 0.88 tooling) and npm 10 (npm workspaces).

```bash
git clone https://github.com/Hashtagsmile/react-native-quick-preview.git
cd react-native-quick-preview
npm install          # also builds the library (its `prepare` script)

npm run build        # build the library (react-native-builder-bob: ESM + types)
npm run type-check   # TypeScript, no emit
npm run lint         # ESLint over the library source
npm test             # unit tests (Jest)
npm run example      # start the Expo example app
```

On iOS and Android the example runs the library's TypeScript source (the package's `react-native` entry), so changes in `packages/react-native-quick-preview/src` hot-reload without a rebuild. The web build and TypeScript in the example (your editor's types) read the built `lib`, as an app installing the package would: `npm install` builds it once, and `npm run build` rebuilds it after you change the library while you work on web behaviour or the public types (builder-bob has no watch mode).

The example app in `apps/expo-quick-preview-example` is a gallery of seven real-world screens: social feed, shop, music, chat link previews, places map, team directory and files. Long-press to peek, tap the peek to open it. Run it with Expo Go or a simulator (`npm run example:ios` / `npm run example:android`).

## CI and releases

CI ([ci.yml](.github/workflows/ci.yml)) runs on every push and PR to `main`: install, type check, lint, unit tests, build, and `npm run check:package`, which dry-runs `npm pack` and fails if an entry point in the package's `package.json` is missing from the tarball or a test or config file is in it.

Releases are automatic. When the package version changes on `main`, the [release workflow](.github/workflows/release.yml) re-runs all checks, publishes to npm with provenance, then tags `v<version>` and creates a GitHub Release. If the version is already on npm it does nothing, so ordinary pushes are safe. It authenticates with [npm Trusted Publishing](https://docs.npmjs.com/trusted-publishers) (OIDC), so there's no token to rotate; the trusted publisher is configured once in the package settings on npmjs.com. It can also be run manually from the Actions tab, including as a dry run.

To cut a release:

1. Bump `version` in `packages/react-native-quick-preview/package.json`
2. Add a section to [CHANGELOG.md](CHANGELOG.md)
3. Push (or merge) to `main` — the rest happens on its own

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Short version: fork, branch from `main`, make sure `npm run type-check`, `npm run lint`, `npm test` and `npm run build` pass, and open a PR.

## License

MIT © [Oliver Lindblad](https://github.com/Hashtagsmile)
