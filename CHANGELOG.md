# Changelog

All notable changes to `react-native-quick-preview` are documented here.
The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/).

## [Unreleased]

Fixes from an audit of 2.2.0, and the type, lint and build setup a React Native library is expected to have. Checked with the unit tests (each new one fails on 2.2.0); not yet run on a simulator, emulator or device. The build change was checked by bundling the example app (Expo SDK 58) for iOS, Android and the web, and opening and closing a preview in a browser from the web bundle.

### Added

- **`labels` on `PreviewProvider`** translates what screen readers hear from the library itself: the open and close announcements, the backdrop's "Close preview" button, the name of a preview without an `accessibilityLabel`, and `QuickPreviewPressable`'s "Show preview" action. Unset ones stay English; a nested provider uses its parent's. New type: `QuickPreviewLabels`.

### Fixed

- **`QuickPreviewPressable` opens in the provider it's under.** It went through the static handle, which picks the provider mounted last anywhere in the app, while it took `defaultOptions` from the nearest one. With a second provider (in a tab, or beside the app's), a peek could open in a screen out of view, with another provider's options. It now uses the nearest provider, like `useQuickPreview()`, and falls back to the static handle only with no provider above it.
- **The sheet's swipe leaves sideways and upward drags to the content.** Any 10 pt move in any direction started it, so a horizontal list inside a sheet lost its swipes on Android, and an upward drag moved nothing. It now starts only on a downward drag and gives way once the finger moves 10 pt sideways.
- **A sheet narrowed with `size.maxWidth` is centred.** It stuck to the left edge.
- **The sheet slides in from just below the screen.** It always started 1000 pt down, so a short sheet spent the first third of its 300 ms slide out of sight (it seemed to lag behind the backdrop), and on a tall screen the top of a tall sheet showed before it moved. It now waits for its height, starts just below the edge, and slides out just as far.

### Changed

- **The sheet is laid out inside a host along the bottom edge** instead of being absolutely positioned itself, which is what centres it. A `left` or `right` in `containerStyle` now shifts the sheet rather than insetting it; inset it with `marginHorizontal`.
- **Gestures are built once per configuration** (`QuickPreviewPressable`, the sheet), as gesture-handler recommends, instead of on every render. In a long list, re-renders no longer reattach every item's handlers.
- **Type-checking sees React Native's types.** `moduleResolution` was `node`, which can't reach the types React Native 0.80+ publishes through `exports`, and `noImplicitAny: false` hid that: `react-native` was typed `any` throughout. It's `bundler` now, with full `strict`. View refs are typed `ComponentRef<typeof View>`, which is right on both the old and the new React Native types.
- **Lint enforces the Rules of Hooks** (`eslint-plugin-react-hooks`). The effects that run once on purpose say why where they opt out.
- **Built with react-native-builder-bob instead of tsup**, as `create-react-native-library` sets a library up: ES modules only, one file per source file, and per-file types. What an app gets:
  - **iOS and Android (Metro): unchanged.** The `react-native` entry still points at `src/index.ts`, so the app's Reanimated/worklets Babel plugin still transforms the library's worklets (see 2.0.0). Bundling the example confirms Metro takes `src/` on both.
  - **Web and other bundlers** (Metro on web, webpack, Vite) get `lib/module/index.js`, Babel's output file by file with `.js` import paths, instead of the single esbuild bundle `dist/index.mjs`.
  - **No CommonJS build.** `main`, `module` and the `default` export all point at the ES module, so `require` loads it too: bundlers, Metro and babel-jest handle that, and so does Node's own `require()` on 20.19+ and 22.12+. Jest with React Native's preset resolves the `react-native` entry (the source) as before. A Jest setup that doesn't (jsdom with react-native-web, for example) got the CommonJS `dist/index.js` without transforming it; it now needs `react-native-quick-preview` in `transformIgnorePatterns`. In exchange, an app that both `import`s and `require`s the package can no longer load two copies, each with its own `PreviewProvider` context and static `QuickPreview` handle.
  - **Types** come from `lib/typescript/src/`, one `.d.ts` per module with ESM import paths, instead of the bundled `dist/index.d.ts`. The example app type-checks against them unchanged.
  - A `source` export condition points at `src/index.ts` as well. The tarball is 79 kB instead of 120 kB. `dist/` is gone; `exports` never let an app import it.
- **Development:** `npm install` builds the library (its `prepare` script runs `bob build`), and `npm run build` rebuilds it; there's no watch mode, so `npm run dev` is gone. The build needs Node 22.22.2+ or 24.15+. CI and the release workflow now run `npm run check:package`, which fails if an entry point in `package.json` is missing from the tarball or a test or config file is in it.

## [2.2.0] - 2026-12-01

Menu sections, press-and-slide, the web context menu, and keyboard and screen-reader ways out of a preview. Plus fixes from running every option on the iOS simulator (Expo Go SDK 54, and SDK 58 with gesture-handler 3.3), an Android emulator (API 30: gesture-handler 2.28 in Expo Go SDK 54, 3.3 in Expo Go SDK 58) and in a browser (react-native-web 0.21, Expo SDK 54 and 58), each reproduced before and checked after. A minor version because some of them change what an app can observe; see the notes on each. Nothing has been run on a physical device, and the VoiceOver and TalkBack changes have not been checked by listening to a screen reader.

### Added

- **Menu sections.** `actions` also takes `{ title?, actions: [...] }` groups: their rows are set apart by a wider gap, under an optional heading. Plain actions next to each other form a section of their own, so existing `actions` arrays render as before. New types: `QuickPreviewActionGroup`, `QuickPreviewMenuItem`.
- **Press and slide.** As in the native menu, the finger that long-pressed an item can stay down, slide onto a menu row (it's highlighted) and lift to choose it. Lifting anywhere else, without having moved 10 pt from where the peek opened, or after the system cancelled the touch, chooses nothing, and the finger only reaches the menu of the preview it opened. Lists still scroll: the slide only starts once the long press has fired.
- **Context menu on the web.** The context menu (right-click, the menu key or Shift+F10) on a `QuickPreviewPressable` opens its preview, so it can be opened without a long press. A disabled item says so to screen readers.
- **Ways out for screen readers and keyboards.** VoiceOver's escape gesture (two-finger Z) closes the preview, and so does Escape on the web, even when the backdrop doesn't close it. On the web the app behind an open preview is `inert`, and focus goes back where it was when the preview closes.

### Fixed

- **Menu actions and `onPreviewPress` work on Android.** Both were gesture-handler `Pressable`s. On Android their native button never received a layout event (gesture-handler 2.28, Expo Go SDK 54), so each took itself to be 0×0 and dropped every press. 2.1.x renders them the same way, so in that setup no menu action and no peek-and-pop tap has done anything since 2.1.0. They are React Native's `Pressable` now.
- **Menu rows work on the web.** Every action row ignored clicks in a browser (Expo Snack's web preview included): gesture-handler's Pressable starts a press on web only when its DOM role is `button`, and the rows' `menuitem` role replaced it. With React Native's `Pressable` the rows take clicks, and Enter when focused.
- **TalkBack and VoiceOver focus return to the item.** Hiding the app behind an open preview took the screen reader's focus off the `QuickPreviewPressable`; it goes back to it when the preview has closed.
- **VoiceOver lists no raw "activate" action.** iOS reads every accessibility action out by name; the item and the backdrop now activate the standard way.
- **`QuickPreviewScrollView` scrolls in the sheet on Android.** It was React Native's `ScrollView`, and the sheet's swipe took every drag before it, so the content never moved. It is gesture-handler's `ScrollView` now: a drag that starts on the content scrolls it, and the sheet closes from its top edge.
- **A press of any length before the long press is a tap.** `QuickPreviewPressable` ignored a release held between 220 ms and `delay` (350 ms by default): neither `onPress` nor the peek ran, and the item only bounced.
- **VoiceOver reads "Show preview".** iOS names a custom accessibility action after its `name`, so the long-press action was read out as "longpress". On iOS it's now named after `accessibilityPreviewLabel`; Android keeps its standard long-click action with the label.
- **`dismissOnPanDown: false` really stops the swipe.** A fast downward flick still closed the sheet. The pan is now off, so the sheet doesn't move at all.
- **The sheet fits on screen.** With tall content it grew past the top of the screen, and a `QuickPreviewScrollView` inside had no bounded height to scroll in. It's now never taller than the screen below the status bar. When content is cut (by that or by `size`), the menu stays visible instead of being clipped off the bottom.
- **`dismissOnBackdropPress: false` blocks the app behind.** The dimmed area let taps and scrolls through to the app under the preview. It now takes them and does nothing. Its tap target always has a background, invisible under the dim: on Android, gesture-handler looks past a view without a gesture of its own unless it has a background, so a tap on the dim (with a custom `renderBackdrop` or a transparent `backdropColor` too) could also run a gesture-handler gesture of the app underneath. Checked on an Android emulator with gesture-handler 3.
- **`PreviewProvider defaultOptions` apply everywhere.** `QuickPreviewPressable` overrode `variant` with its own value, and `QuickPreviewComponent` ignored the defaults entirely. One exception stays on purpose: a `QuickPreviewPressable` peek closes on a tap outside it unless its own `previewOptions` say otherwise, because on iOS that tap may be its only way out.
- **Android back closes the preview first.** The provider's listener was registered once at mount, so any navigator that subscribed later handled back first and popped the screen under an open preview. The listener is now added when a preview opens. `QuickPreviewComponent` gets the same, and calls `onClose` on back as its docs said.
- **TalkBack stays inside the preview.** `accessibilityViewIsModal` only works on iOS; on Android the app behind the preview is now hidden from TalkBack while one is open.
- **`onOpenEnd` fires when the preview has arrived**, at the end of the card's or sheet's entrance (about 300 ms), not after a 180 ms fade while it was still moving. It no longer fires after a close has started, and a sheet grabbed during its slide-in reports it once it settles back. When `present()` replaces an open preview, the old one's close callbacks still come before the new one's `onOpenStart`.
- **`present()` with nothing to show** (`null`, `undefined`, `false`) closes instead of reporting an open preview that never renders, which also swallowed the next back press.
- **Two `PreviewProvider`s**: unmounting the inner one left the static `QuickPreview` handle empty. It now falls back to the outer one. The innermost provider takes the static calls even when both mount at once (a provider inside a native modal screen).
- **No BackHandler error on the web.** Outside Expo (Next.js, Vite, webpack) react-native-web logged an error on every open; the back button is only listened to on Android.
- **A `close()` right after `present()`** with an `origin` could be overridden by the entrance still waiting on its measurement.
- **React StrictMode** (development) reported a close and a second open on every open.

### Changed

- The open announcement uses `accessibilityLabel` when you pass one ("Product opened" instead of "Quick preview opened"). A `QuickPreviewPressable`'s own `accessibilityLabel` names its preview.
- Menu rows are React Native `Pressable`s: `menuitem`s in a `menu` with section titles as headings on iOS and Android, and on the web `button`s in named groups (a web `menu` promises arrow-key navigation).
- On Android, a long press gives up when the finger drifts 8 dp, Android's own long-press slop, instead of 10.
- `actions` (in `QuickPreviewOptions` and on `QuickPreviewPressable`) is typed `QuickPreviewMenuItem[]` instead of `QuickPreviewAction[]`. Passing an array of actions compiles as before. Code that reads the entries through these types (for example a wrapper typed with `QuickPreviewOptions['actions']` that maps or filters them) needs to narrow each entry first: `'actions' in item` means it's a section, which has no `onPress` and an optional `title`. Or type your own array as `QuickPreviewAction[]`.
- In a sheet with a fixed height (`containerStyle` `height`), the content fills the space and the menu sits at the bottom. Content positioned `absolute` at the top level of a sheet is placed within the content area, between the grabber and the menu.
- Docs: a shadow on `containerStyle` needs `boxShadow` on React Native 0.76+ (the container clips, which hides the older `shadow*` props on iOS; the README shows what to do on older versions); the sheet's top corners and vertical padding take the longhand props; `accessibilityRole` is read by web screen readers only. The README said to put gesture-handler touchables inside a preview; it now says React Native's `Pressable`, the one that works on Android. With `onPreviewPress` the peek is one button for screen readers; the README says so. The popover closes on a tap outside or back, not on a swipe (only the sheet swipes). The README also documents `QuickPreviewComponent`'s props, a second `PreviewProvider` inside a native modal, what a second `present()` replaces, the popover's height cap (86% of the screen), and that press-and-slide is `QuickPreviewPressable`'s alone.
- The example app's screens open the item with `onPreviewPress` (React Native's `Pressable` where a peek needs its own), instead of a gesture-handler `Pressable` inside the peek, and the Team screen's Message and Call are menu actions instead of buttons that couldn't be pressed.

## [2.1.3] - 2026-11-30

### Fixed

- Tapping beside the popover's action menu now closes the preview. The views that position the menu and the card span the full width of the popover, wider than the menu, and they took the touch, so a tap in that strip did nothing. They now pass touches through to the backdrop. The same applied beside the card when `containerStyle` makes it narrower than the popover. Found on the iOS simulator, and verified there before and after the fix.

## [2.1.2] - 2026-11-30

Documentation only — no library code changes.

### Changed

- The README now lists Bluesky's `@bsky.app/peek-menu` alongside `Link.Preview`, zeego and `react-native-ios-context-menu` as an iOS-only peek (it renders a passthrough view on Android), and shows how its API maps onto this one.

## [2.1.1] - 2026-11-27

Documentation only — no library code changes. Published so the README on npm matches the one on GitHub.

### Changed

- The README's tables now fit npm's page. The props and `present()` option tables were four columns wide, which pushed the Description column off-screen on npmjs.com; they're now two columns (name | description, with the type and default leading the description). The comparison table uses short cells with footnotes instead of being cut off.
- Documented the `accessibilityRole` option, gave `backdropColor`'s real default (`rgba(0,0,0,0.5)` light, `rgba(0,0,0,0.6)` dark), and noted that swipe-to-close is sheet-only and that the sheet ignores `origin`.
- The example app is described as the seven-screen gallery it is, instead of "e-commerce, article and travel" patterns.

## [2.1.0] - 2026-11-27

### Added

- **Context-menu actions.** `actions: [{ title, onPress, icon?, destructive?, disabled? }]` renders a menu under the popover, or at the bottom of the sheet, on iOS and Android. Pressing an action closes the preview, then runs it. `QuickPreviewPressable` takes `actions` directly.
- **Grow from the item.** The popover morphs out of the pressed item's on-screen rect instead of fading in at the center. `QuickPreviewPressable` measures the item automatically (opt out with `animateFromItem={false}`); imperative callers can pass `origin: { x, y, width, height }`.
- **Theming and dark mode.** `colorScheme: 'light' | 'dark' | 'system'`, `containerStyle`, `backdropColor`, and `renderBackdrop` (e.g. a blur view). The default stays light, so existing apps look the same.
- **Shrinks back on close.** Closing now animates out instead of disappearing: the popover shrinks back into the item it grew from (or fades without an origin), the sheet slides down from wherever it is, and the backdrop fades. Touches pass through to the app while it animates. `isOpen()` turns false immediately; `onCloseEnd` fires when the animation finishes.
- **`onPreviewPress`** on `QuickPreviewPressable`: tapping the open peek closes it and runs the callback ("peek and pop"). This replaces the hand-rolled "gesture-handler `Pressable` + `QuickPreview.close()`" wrapper.
- **Screen-reader support for the long-press.** `QuickPreviewPressable` exposes a "Show preview" accessibility action (label via `accessibilityPreviewLabel`) and maps "activate" to `onPress`, so VoiceOver / TalkBack users can open the peek without performing a long-press.
- **`PreviewProvider defaultOptions`** sets app-wide defaults; options passed to `present()` override them.
- New public types: `QuickPreviewAction`, `QuickPreviewColorScheme`, `QuickPreviewOrigin`.

### Changed

- **`react-native-portalize` is no longer a peer dependency.** It's unmaintained (last release 2022); the provider now renders its own overlay, and the headless `QuickPreviewComponent` portals into it. Apps can uninstall portalize. Keeping it installed is harmless.
- Supports Expo SDK 58 / React Native 0.88, Reanimated 4.7 and Gesture Handler 3. The library's dev setup and the example app are on SDK 58; Jest now uses `@react-native/jest-preset`.
- The `react-native` peer range is now `>=0.72` (was `>=0.64`, which the Reanimated 3+ / Gesture Handler 2+ requirement never actually allowed).

### Fixed

- `onOpenEnd` was called directly from the UI-thread animation callback; it now goes through `runOnJS`, so it fires reliably.
- If the pressed item can't be measured (the host never answers `measureInWindow`), the peek still opens, centered, instead of not opening at all.

### Notes

- With Gesture Handler 3, a missing `<GestureHandlerRootView>` now throws in development. The library has always required it; GH2 just failed silently.

## [2.0.2] - 2026-07-06

### Fixed

- The preview no longer crashes the host app when no `<SafeAreaProvider>` is mounted. `QuickPreviewRoot` read its insets via `useSafeAreaInsets()`, which **throws** ("No safe area value available…") when there's no provider — a harsh failure mode for a drop-in peek utility. It now reads `SafeAreaInsetsContext` directly and falls back to zero insets, so `<SafeAreaProvider>` is **recommended** (for correct notch / home-indicator spacing) but no longer **required**. The README quick-start and Requirements now show and describe the provider accordingly.

## [2.0.1] - 2026-07-05

Documentation and CI only — no library code changes.

### Changed

- README now leads with two real on-device demo GIFs — the social feed and the shop — shown side by side.
- Marked `2.0.0` as released and tidied stale doc counts/versions (the example gallery is seven use cases, not six).
- CI runs on Node 20/22/24 with `actions/checkout@v5` + `actions/setup-node@v5` (the `@v4` actions targeted the now-deprecated Node 20 runtime).

## [2.0.0] - 2026-07-05

Complete rewrite from a single controlled component to a headless provider + controller architecture.

### Breaking changes

- The v1 `<QuickPreview visible={...} onClose={...}>` component API is gone. Mount `<PreviewProvider>` once at the app root and present content imperatively instead.
- v1 props (`visible`, `onClose`, `onPressCard`, `enableSwipeToClose`, `closeOnBackdropPress`, `theme`, `animationDuration`) no longer exist. See the migration notes below.
- `react-native-reanimated` (>= 3) is now a required peer dependency, alongside `react-native-gesture-handler`, `react-native-portalize`, and `react-native-safe-area-context`.

### Added

- `PreviewProvider` — hosts the preview layer; single mount point.
- `useQuickPreview()` — hook returning the controller (`present`, `close`, `update`, `isOpen`).
- `QuickPreview` — static controller handle with the same methods, usable outside React components (Gorhom-style). Safe no-op with a dev warning before the provider mounts.
- Two presentation variants: centered `popover` and bottom `sheet`, with `size` constraints (`auto`, fixed number, or `maxHeight`/`maxWidth`).
- `QuickPreviewPressable` — long-press-to-preview wrapper with press-down scale animation, tap-through `onPress`, and optional haptics via `expo-haptics`.
- `QuickPreviewScrollView` — gesture-aware scroll view so scrollable preview content doesn't fight the swipe-to-dismiss gesture.
- `QuickPreviewComponent` — the low-level headless component, exported for fully custom hosts.
- Animation lifecycle callbacks: `onOpenStart`, `onOpenEnd`, `onCloseStart`, `onCloseEnd`.
- Accessibility: screen-reader announcements on open/close, `accessibilityLabel` support, Android hardware back button closes the preview.
- ESM build (`dist/index.mjs`) alongside CJS and TypeScript declarations.

### Fixed

- `react-native-reanimated` was imported by the library but never declared as a peer dependency, crashing consumers that didn't already have it installed.
- Removed invalid `accessibilityRole="dialog"` (not a valid React Native accessibility role) from the popover and sheet containers; modality is handled on the root view.
- `present()` no longer merges options from the previous presentation into the next one — each `present` starts from a clean slate. Merging remains the job of `update()`.
- The `size` option is now actually applied: a number caps the preview's height, an object caps `maxHeight`/`maxWidth`, on both the popover and the sheet.
- `QuickPreviewPressable` no longer `require`s `expo-haptics` at module load. The optional require broke Metro bundling for every app that didn't have expo-haptics installed. Haptics are now injected via the new `onLongPressStart` callback (the `haptics` prop is gone).
- `QuickPreviewPressable` gesture callbacks are now worklet-safe: preview content is created on the JS thread via `runOnJS`, and the press-scale animation mutates the shared value directly inside the worklet instead of calling back into JS.
- Replaced the bouncy spring open animations with smooth ease-out timing. The popover scales in (`0.96 → 1`) and the sheet slides up with `Easing.out(Easing.cubic)` and no spring overshoot — the old `withSpring({ damping: 18 })` was underdamped and visibly bounced.
- Documented that tappable content **inside** a preview must use `react-native-gesture-handler` touchables, not React Native's — the preview renders in a gesture-handler overlay where RN's `Pressable`/`TouchableOpacity` don't reliably receive taps. Updated the example screens accordingly so tap-to-navigate works from an open preview.
- **The `react-native` entry now points to the TypeScript source, not the bundled `dist`.** A library that uses Reanimated worklets must let the *consumer's* Babel plugin transform them — esbuild-bundled output leaves the worklets untransformed, which on Reanimated 4 fails at runtime with "native module that doesn't exist". React Native / Metro now consumes `src`, so the consumer's Reanimated Babel plugin transforms the library's worklets correctly. The compiled `dist` (CJS/ESM/types) is retained for non-RN consumers via `main`/`module`/`types`. (This is the standard distribution model for Reanimated libraries — see [reanimated#4979](https://github.com/software-mansion/react-native-reanimated/discussions/4979).)

### Internal

- Full **TSDoc** across the public API — every `present()` option, the controller methods, the hook, the provider, the headless component props, and the scroll view, with `@example` blocks on the main entry points. The docs are preserved in the shipped `.d.ts`, so consumers get complete autocomplete and hover documentation in their editor.
- Unit test suite (Jest + Testing Library) covering the provider contract, the static handle, size resolution, and the headless component; runs in CI on Node 20/22/24. The library lints with zero warnings.
- Ships the TypeScript **source** to React Native (so the consumer's Reanimated Babel plugin transforms the worklets — see above) alongside compiled CJS/ESM/types for other tools; `__tests__` are excluded from the tarball.
- README documents when to use this library versus native context-menu libraries and Expo Router's `Link.Preview`, with **Requirements**, **Compatibility**, and **Limitations** sections and a 3-step "Add it to your app" guide.
- The example app is a **gallery of seven real-world use cases** — Social Feed (grid → popover peek), Shopping (grid → sheet quick-view), Music (list → peek with Play), Messages (long-press a shared link → peek its destination, the cross-platform answer to Expo Router's iOS-only `Link.Preview`), Places (map with pins → sheet peek), Team (directory → profile peek with quick actions), and Files (Quick Look → image popover / document scroll-sheet) — on Expo SDK 54, verified to bundle on both iOS and Android.

### Migration from 1.x

```tsx
// v1
<QuickPreview visible={visible} onClose={() => setVisible(false)}>
  <Content />
</QuickPreview>

// v2
const { present, close } = useQuickPreview()
present(<Content />, { variant: 'popover', dismissOnBackdropPress: true })
```

## [1.0.5] - 2025-08-24

### Fixed

- Corrected package metadata and repository links.

## [1.0.4] - 2025-08-24

Initial public release.

### Added

- `<QuickPreview>` controlled modal component with fade/scale animations, swipe-to-close, backdrop press handling, light/dark theme, and long-press-to-open examples.

[2.2.0]: https://github.com/Hashtagsmile/react-native-quick-preview/compare/v2.1.3...v2.2.0
[2.1.3]: https://github.com/Hashtagsmile/react-native-quick-preview/compare/v2.1.2...v2.1.3
[2.1.2]: https://github.com/Hashtagsmile/react-native-quick-preview/compare/v2.1.1...v2.1.2
[2.1.1]: https://github.com/Hashtagsmile/react-native-quick-preview/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/Hashtagsmile/react-native-quick-preview/compare/v2.0.2...v2.1.0
[2.0.2]: https://github.com/Hashtagsmile/react-native-quick-preview/compare/v2.0.1...v2.0.2
[2.0.1]: https://github.com/Hashtagsmile/react-native-quick-preview/compare/v2.0.0...v2.0.1
[2.0.0]: https://github.com/Hashtagsmile/react-native-quick-preview/releases/tag/v2.0.0
[1.0.5]: https://www.npmjs.com/package/react-native-quick-preview/v/1.0.5
[1.0.4]: https://www.npmjs.com/package/react-native-quick-preview/v/1.0.4
