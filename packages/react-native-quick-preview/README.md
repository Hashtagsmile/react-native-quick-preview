# react-native-quick-preview

[![npm](https://img.shields.io/npm/v/react-native-quick-preview.svg)](https://www.npmjs.com/package/react-native-quick-preview)
[![CI](https://github.com/Hashtagsmile/react-native-quick-preview/actions/workflows/ci.yml/badge.svg)](https://github.com/Hashtagsmile/react-native-quick-preview/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](https://github.com/Hashtagsmile/react-native-quick-preview/blob/main/LICENSE)
[![Try it in Expo Snack](https://img.shields.io/badge/Expo_Snack-Try_it_live-4630EB?logo=expo&logoColor=white)](https://snack.expo.dev/@oliver.at.sellpy/react-native-quick-preview)

**The iOS long-press peek, on Android too.** Long-press an item and a preview of it grows out of your finger, with a context menu underneath. It looks and behaves the same on iOS and Android, shows any React content, and works in Expo Go because it has no native code.

Expo Router's `Link.Preview`, zeego, `react-native-ios-context-menu` and Bluesky's `@bsky.app/peek-menu` all stop at iOS. This library gives you the same peek and menu on both platforms, with one component.

<p align="center">
  <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-quick-preview/main/demo-android.gif" width="31%" alt="Android — long-press a photo: the peek grows out of it with a context menu underneath" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-quick-preview/main/demo-feed.gif?v=2" width="31%" alt="Social feed — long-press a photo to peek the post, tap to open" />
  &nbsp;
  <img src="https://raw.githubusercontent.com/Hashtagsmile/react-native-quick-preview/main/demo-shop.gif?v=2" width="31%" alt="Shop — long-press a product for a bottom-sheet quick-view" />
</p>

<p align="center"><sub>Left: Android, peek + context menu. Middle and right: feed peek and shop bottom sheet.</sub></p>

## Quick start

**1. Install** (most apps already have the three peers; React Navigation and Expo Router pull them in):

```bash
npx expo install react-native-quick-preview react-native-reanimated react-native-gesture-handler react-native-safe-area-context
```

**2. Wrap your app once:**

```tsx
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { PreviewProvider } from 'react-native-quick-preview'

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <PreviewProvider>
        <YourApp />
      </PreviewProvider>
    </GestureHandlerRootView>
  )
}
```

**3. Wrap any list item:**

```tsx
import { QuickPreviewPressable } from 'react-native-quick-preview'

<QuickPreviewPressable
  onPress={openProduct}                                      // tap: open it
  renderPreview={() => <ProductCard product={product} />}    // long-press: peek
  onPreviewPress={openProduct}                               // tap the peek: open it
  actions={[
    { title: 'Add to cart', onPress: addToCart },
    { title: 'Share', onPress: share },
    { title: 'Remove', destructive: true, onPress: remove },
  ]}
>
  <ProductThumbnail product={product} />
</QuickPreviewPressable>
```

That's it: a long-press peek with a context menu, on iOS and Android, in Expo Go. The peek grows out of the item, shrinks back into it when closed, and closes on a tap outside or the Android back button (a sheet also on a swipe down).

## Why use it

- **Android parity.** The peek-with-a-menu is an iOS system feature, so the native options (`Link.Preview`, zeego, `react-native-ios-context-menu`, `@bsky.app/peek-menu`) are iOS-only. This renders the same peek and menu on both platforms.
- **Any content.** You render the preview: a product card, a post, a profile, a file. It isn't tied to a route or a native menu.
- **No native build.** Pure JS on top of Reanimated and Gesture Handler. Works in Expo Go, needs no prebuild or config plugin.
- **Callable from anywhere.** A hook, or a static `QuickPreview.present(<Card />)` that works from a store, a service or a notification handler.

| | **This library** | `Link.Preview` | zeego / ios-context-menu | gorhom bottom-sheet |
| --- | :---: | :---: | :---: | :---: |
| Peek on **Android** | ✅ | ❌ | ❌ ¹ | ❌ |
| Context-menu actions | ✅ | iOS only | iOS only | ❌ |
| Previews **any content** | ✅ | ❌ ² | ✅ | ✅ |
| Grows out of the item | ✅ | ✅ | ✅ | ❌ |
| No native build | ✅ | Expo Router only | ❌ | ✅ |
| Callable outside React | ✅ | ❌ | ❌ | ❌ |
| Exact native iOS look | close | ✅ | ✅ | n/a |

<sub>¹ Android gets a plain menu, without the peek. ² `Link.Preview` (Expo Router) shows the route the link points to.</sub>

**When not to use it:** if you're iOS-only and want the exact system look (system blur, system haptics), use `react-native-ios-context-menu`, zeego or Expo Router's `Link.Preview`. A Reanimated re-creation gets close; it isn't identical. If you only need a bottom sheet, use `@gorhom/bottom-sheet`.

## Coming from zeego or `Link.Preview`

If you already use an iOS-only peek and need it on Android too, the pieces map roughly one to one:

| zeego / ios-context-menu | Expo Router `Link.Preview` | react-native-quick-preview |
| --- | --- | --- |
| `ContextMenu.Trigger` | `Link.Trigger` | the children of `QuickPreviewPressable` |
| `ContextMenu.Preview` | `Link.Preview` (renders the route) | `renderPreview` (renders any element) |
| `ContextMenu.Item` + `onSelect` | `Link.MenuAction` + `onPress` | `actions: [{ title, onPress }]` |
| `destructive` item | `destructive` action | `destructive: true` |
| tap the preview | tap the preview (navigates to `href`) | `onPreviewPress` |

Bluesky's `@bsky.app/peek-menu` maps the same way: the children of `PeekMenu.Trigger` are your item, its `preview` becomes `renderPreview` (any element, not only an image or a link card), `PeekMenu.MenuItem` with `onSelect` becomes `actions`, and `onPreviewPress` keeps its name.

You can also keep the native library on iOS and use this one on Android only, by choosing the component with `Platform.OS`. Using this one on both platforms gives you a single code path and the same look everywhere.

## How it works

Wrap each list or grid item in `QuickPreviewPressable`:

```text
        ┌─ tap ─────────────────────────────► onPress (your detail screen)
 item ──┤
        └─ long-press ─► peek ─┬─ tap peek ──► onPreviewPress (usually the same)
                               ├─ tap action ► that action's onPress
                               └─ tap outside / back ─► closes
```

You build **one new thing per item: the preview content**, usually a compact version of a card you already have. The "full screen" is the route you already navigate to.

**Sizing the peek.** The popover is a finished card: rounded, clipped, and 92% of the screen wide (up to 520pt). Together with its menu it's at most 86% of the screen tall: taller content is cut off at the bottom of the card, and the menu stays visible. For long content, use `variant: 'sheet'` with a [`QuickPreviewScrollView`](#scrollable-previews). Let your content fill the card; don't give it a fixed `width`. To make the peek smaller, size the *card* with the `size` option instead:

```tsx
<QuickPreviewPressable
  renderPreview={() => <ProductCard product={product} />}
  previewOptions={{ size: { maxWidth: 340 } }}
>
  <ProductThumbnail product={product} />
</QuickPreviewPressable>
```

For an image that should span the card, `width: '100%'` with an `aspectRatio` is enough; the card's `overflow: 'hidden'` rounds the corners for you.

### Peer dependencies

| Peer dependency | What it's for | Native? |
| --- | --- | --- |
| `react-native-reanimated` | The peek animation (worklets) | yes |
| `react-native-gesture-handler` | Long-press & swipe gestures | yes |
| `react-native-safe-area-context` | Sheet insets (its `<SafeAreaProvider>` is recommended, not required) | yes |

If Reanimated and Gesture Handler are already installed, adding this library is **JS-only, with no native rebuild**. Reanimated needs its Babel plugin; Expo sets that up via `babel-preset-expo`. Bare React Native notes are under [Requirements](#requirements).

> Upgrading from 2.0? `react-native-portalize` is no longer needed. The library ships its own overlay, so you can uninstall it.

## Requirements

- **React Native** ≥ 0.72 (peer). Tested on RN 0.88 (Expo SDK 58).
- **React** ≥ 18.2.
- **Peer dependencies** (must be installed in your app): `react-native-reanimated` (≥ 3; both Reanimated 3 and 4 are supported), `react-native-gesture-handler` (≥ 2; 2.x and 3.x are supported), `react-native-safe-area-context` (≥ 4).
- **Reanimated's Babel plugin** must be configured — this is required, not optional. React Native consumes this library's TypeScript source (the standard distribution model for Reanimated libraries), so the plugin transforms its worklets as part of your app's build. Expo configures it for you via `babel-preset-expo`; bare RN apps add it manually (`react-native-worklets/plugin` on Reanimated 4, `react-native-reanimated/plugin` on Reanimated 3). On Expo SDK 54 and later, do **not** also add the plugin by hand — `babel-preset-expo` already includes it, and a duplicate breaks worklets.
- Your app must render `<PreviewProvider>` at its root, inside a `<GestureHandlerRootView>` (step 2 above). With Gesture Handler 3 this is enforced: a missing `GestureHandlerRootView` throws in development instead of silently ignoring gestures.
- **Inside a native modal** (React Native's `<Modal>`, or a native-stack screen presented modally on iOS, e.g. `presentation: 'modal'`), a preview from the root provider opens behind the modal. Give the modal its own provider: wrap its content in `<GestureHandlerRootView style={{ flex: 1 }}><PreviewProvider>…</PreviewProvider></GestureHandlerRootView>`. `QuickPreviewPressable` and `useQuickPreview()` use the nearest provider above them, with its `defaultOptions` and `labels`. Only the static `QuickPreview` doesn't know where it's called from: it goes to the innermost provider mounted anywhere in the app, and back to the root one once the modal unmounts. If you call it while a nested provider stays mounted (in a tab, say), use `useQuickPreview()` there instead.
- `<SafeAreaProvider>` (from `react-native-safe-area-context`) is **recommended** so a sheet (`variant: 'sheet'`) stays below the status bar and clears the home indicator (the centered popover doesn't use insets), but **not required**. Without one the preview falls back to zero insets instead of crashing. React Navigation and Expo Router already mount it, so most apps have it.
- `expo-haptics` is **optional** — only needed if you want haptics; pass it to `QuickPreviewPressable` via `onLongPressStart`.

## Presenting from outside components

`QuickPreview` is a static handle to the same controller. Use it in event handlers, services, or anywhere React context isn't available. Before the provider mounts it's a safe no-op (with a warning in dev builds).

```tsx
import { QuickPreview } from 'react-native-quick-preview'

QuickPreview.present(<MyPreviewContent />, { variant: 'sheet' })
QuickPreview.update({ size: { maxHeight: 480 } })
QuickPreview.isOpen() // boolean
QuickPreview.close()
```

## QuickPreviewPressable

The component you'll use for almost everything. A tap runs `onPress`, a long-press opens the peek, and the item scales down slightly while pressed.

```tsx
import * as Haptics from 'expo-haptics' // optional
import { QuickPreviewPressable } from 'react-native-quick-preview'

<QuickPreviewPressable
  onPress={openProduct}
  renderPreview={() => <ProductPreview product={product} />}
  onPreviewPress={openProduct}
  actions={[{ title: 'Share', onPress: share }]}
  onLongPressStart={() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium)}
  accessibilityLabel={product.name}
>
  <ProductCard product={product} />
</QuickPreviewPressable>
```

| Prop | Description |
| --- | --- |
| `renderPreview` | `() => ReactNode`, **required**. The peek content, rendered when the long-press fires. |
| `onPress` | `() => void`. A normal tap on the item. |
| `onPreviewPress` | `() => void`. A tap on the open peek ("peek and pop"): the peek closes first, then this runs. |
| `actions` | `QuickPreviewMenuItem[]`. Context-menu rows under the peek, optionally grouped into sections. |
| `previewOptions` | `Partial<QuickPreviewOptions>`. Any `present()` option, e.g. `{ variant: 'sheet' }`, `size` or `colorScheme`. A peek closes on a tap outside it unless `previewOptions` sets `dismissOnBackdropPress: false`; a provider-wide default doesn't turn that off. |
| `animateFromItem` | `boolean`, default `true`. Grow the peek out of the item (popover variant). |
| `delay` | `number`, default `350`. Long-press delay in ms. |
| `scale` | `number`, default `0.98`. The item's scale while pressed: `1` turns the effect off, lower values shrink it more. |
| `onLongPressStart` | `() => void`. Fires right before the peek opens. Use it for haptics or analytics. |
| `disabled` | `boolean`, default `false`. Ignore taps, long-presses and accessibility actions. |
| `style` | `StyleProp<ViewStyle>`. Style of the wrapper (the part that scales). |
| `accessibilityLabel` | `string`. Label of the item for screen readers. |
| `accessibilityPreviewLabel` | `string`, default: the provider's `labels.showPreview` (`'Show preview'`). Name of the screen-reader action that opens the peek. |
| `accessible` | `boolean`, default `true`. The item and its children are one screen-reader element: a button with the preview action. With `false`, VoiceOver and TalkBack reach the children one by one, and the preview action is gone. |
| `testID` | `string`. Test ID of the wrapper, for end-to-end tests. |

The library doesn't import `expo-haptics` itself, so you stay in control of that dependency (and Metro never has to resolve a package you don't use).

## Context-menu actions

Pass `actions` and the preview gets a menu: under the popover card, or at the bottom of the sheet. It works the same on iOS and Android, which is the "peek + menu" combination only native iOS libraries offered before. Pressing an action closes the preview, then runs it.

```tsx
<QuickPreviewPressable
  onPress={() => router.push(`/post/${post.id}`)}
  renderPreview={() => <PostPreview post={post} />}
  actions={[
    { title: 'Share', icon: <ShareIcon />, onPress: () => share(post) },
    { title: 'Copy link', onPress: () => copyLink(post) },
    { title: 'Report', destructive: true, onPress: () => report(post) },
  ]}
>
  <Thumbnail post={post} />
</QuickPreviewPressable>
```

Each action takes `title`, `onPress`, and optionally `icon` (any element, shown at the trailing edge), `destructive` (red) and `disabled`. With `present()`, pass them as `present(node, { actions })`.

**Sections.** Put rows in a `{ title?, actions }` group to set them apart with a wider gap, and an optional heading. Plain actions next to each other form a section of their own.

```tsx
actions={[
  { title: 'Share', onPress: share },
  { title: 'Copy link', onPress: copyLink },
  { title: 'Organize', actions: [
    { title: 'Pin', onPress: pin },
    { title: 'Move to folder', onPress: move },
  ] },
  { actions: [{ title: 'Delete', destructive: true, onPress: remove }] },
]}
```

**Press and slide** (`QuickPreviewPressable` only). As in the native menu, the finger that long-pressed the item can stay down, slide onto a row and lift to choose it. The row under the finger is highlighted. Lifting off the rows chooses nothing. So does lifting before the finger has moved 10 pt from where the peek opened, so a row that appears under a finger held still isn't chosen. A plain tap on a row works too. A preview opened with `present()` (for example from your own `onLongPress`) or with `QuickPreviewComponent` doesn't follow the finger, and its rows respond to taps only.

## Grow from the item

`QuickPreviewPressable` measures the item you long-pressed. The popover grows out of it and, when closed, shrinks back into it, the way the native iOS peek does. It's on by default. Turn it off with `animateFromItem={false}` to get a centered fade instead.

When presenting imperatively, pass the item's rect yourself:

```tsx
ref.current?.measureInWindow((x, y, width, height) => {
  present(<Card />, { origin: { x, y, width, height } })
})
```

## Theming and dark mode

The built-in chrome (container, menu, grabber, backdrop) has a light and a dark palette. Your own content is never restyled.

```tsx
// App-wide: follow the device appearance
<PreviewProvider defaultOptions={{ colorScheme: 'system' }}>

// Per preview
present(<Card />, {
  colorScheme: 'dark',
  containerStyle: { borderRadius: 24 },
  backdropColor: 'rgba(0,0,0,0.7)',
})

// A blurred backdrop (expo-blur is your dependency, not ours)
present(<Card />, {
  renderBackdrop: () => <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />,
})
```

`defaultOptions` on `PreviewProvider` sets defaults for every preview: `present()`, `QuickPreviewPressable` and `QuickPreviewComponent`. Options passed to any of them override the defaults. One exception: a `QuickPreviewPressable` peek always closes on a tap outside it, unless its own `previewOptions` say otherwise, because on iOS that tap may be its only way out.

For a shadow on the container, use `boxShadow` (React Native 0.76+ on the New Architecture, and the web), e.g. `containerStyle: { boxShadow: '0 12px 24px rgba(0,0,0,0.3)' }`. The container clips its content so images follow the rounded corners, and on iOS that clipping hides the older `shadowColor` / `shadowOpacity` / `shadowRadius` props. On older React Native or the Old Architecture, where `boxShadow` doesn't exist, add `overflow: 'visible'` to `containerStyle` and use the `shadow*` props on iOS; your content then has to round its own corners. Android draws the container's `elevation` shadow either way (override it with `elevation` in `containerStyle`).

On the sheet, set the top corners with `borderTopLeftRadius` / `borderTopRightRadius` and the vertical padding with `paddingTop` / `paddingBottom`. The sheet sets those itself, and React Native lets them win over the `borderRadius` and `padding` shorthands.

## Tappable preview content

To make the whole peek open the item, pass `onPreviewPress` to `QuickPreviewPressable` (see [Quick start](#quick-start)). That's all most apps need. The peek is then one button for screen readers, so controls inside it are out of their reach: put those in `actions` instead.

For buttons *inside* your preview content, use React Native's own `Pressable`. It works in the popover and the sheet on iOS, Android and the web. Gesture-handler 2's `Pressable` doesn't on Android: it never learns its own size there and drops every press (seen with gesture-handler 2.28 in Expo Go, SDK 54).

```tsx
// ✓ works inside the preview
import { Pressable } from 'react-native'

// ✗ presses are dropped on Android (gesture-handler 2)
import { Pressable } from 'react-native-gesture-handler'

present(
  <Pressable onPress={() => { QuickPreview.close(); router.push('/detail') }}>
    <ProductPreview product={product} />
  </Pressable>,
  { variant: 'popover' }
)
```

## Scrollable previews

If the preview content scrolls, put it in a `QuickPreviewScrollView`. The sheet is never taller than the screen below the status bar, so long content scrolls inside it. A drag that starts on the content scrolls it; dragging the sheet's top edge closes it. Use it rather than React Native's `ScrollView`: on Android a downward drag on React Native's goes to the sheet's swipe instead of scrolling it back up. `QuickPreviewScrollView` is gesture-handler's `ScrollView`, which takes part in the same gesture handling as the sheet. The sheet's swipe starts only on a downward drag and gives way to a sideways one, so a horizontal list in the sheet (a photo carousel) keeps its swipes.

```tsx
import { QuickPreviewScrollView } from 'react-native-quick-preview'

present(
  <QuickPreviewScrollView>
    <LongArticleContent />
  </QuickPreviewScrollView>,
  { variant: 'sheet' }
)
```

## API reference

### `present(node, options?)`

Available from `useQuickPreview()` and the static `QuickPreview`. Presents `node` as the preview content. Calling it while a preview is open replaces that preview, content and options. The new options are merged over the provider's `defaultOptions` only, not over the open preview's, so pass them again to keep them. To change the options of the open preview without replacing it, use `update()`. The replaced preview disappears without an exit animation and reports `onCloseStart`/`onCloseEnd` before the new one's `onOpenStart`. With nothing to show (`null`, `undefined` or `false`), `present()` closes the open preview instead.

| Option | Description |
| --- | --- |
| `variant` | `'popover' \| 'sheet'`, default `'popover'`. Centered card or bottom sheet. |
| `size` | `'auto' \| number \| { maxHeight?, maxWidth? }`, default `'auto'`. A number caps the height, an object caps height and/or width, `'auto'` fits the content. The popover, card and menu together, is never taller than 86% of the screen. The sheet is never taller than the screen below the status bar, and a sheet narrowed by `maxWidth` is centred. In both, the menu stays visible when the content is cut. |
| `dismissOnBackdropPress` | `boolean`, default `true`. Close when the area outside the preview is tapped. With `false`, that tap does nothing; the app behind the preview never gets it. |
| `dismissOnPanDown` | `boolean`, default `true`. Close on a swipe down (sheet only). With `false`, the sheet doesn't move at all. |
| `actions` | `QuickPreviewMenuItem[]`. Context-menu rows (or `{ title?, actions }` sections): under the popover, or at the bottom of the sheet. |
| `origin` | `{ x, y, width, height }`. Grow the popover out of this window rect. `QuickPreviewPressable` sets it for you; the sheet ignores it. |
| `colorScheme` | `'light' \| 'dark' \| 'system'`, default `'light'`. Palette for the built-in container, menu and backdrop. |
| `containerStyle` | `StyleProp<ViewStyle>`. Extra style for the popover card or the sheet. |
| `backdropColor` | `string`, default `rgba(0,0,0,0.5)` (light) or `rgba(0,0,0,0.6)` (dark). |
| `renderBackdrop` | `() => ReactNode`. Custom backdrop, e.g. a blur view, drawn instead of `backdropColor`, which is then ignored (put any tint inside it). A tap on it closes the preview unless `dismissOnBackdropPress` is `false`. |
| `accessibilityLabel` | `string`. Label of the preview container, also used in the announcement when it opens ("Product opened"). |
| `accessibilityRole` | `AccessibilityRole`. Role of the preview container. Web screen readers use it; on iOS and Android the container isn't a focusable element, so it isn't read out. |
| `onOpenStart`, `onOpenEnd` | `() => void`. The open animation starts / finishes (the card or sheet has fully arrived). |
| `onCloseStart`, `onCloseEnd` | `() => void`. The close animation starts / finishes (the preview is unmounted). |

### Controller

Both `useQuickPreview()` and the static `QuickPreview` expose:

| Method | Description |
| --- | --- |
| `present(node, options?)` | Open a preview with the given content |
| `close()` | Dismiss the current preview |
| `update(options)` | Merge new options into the open preview |
| `isOpen()` | Whether a preview is currently open |

### `QuickPreviewComponent`

A controlled alternative to `present()`: you own the `visible` state, and the content goes in as children. It accepts every `present()` option as a prop, and `PreviewProvider`'s `defaultOptions` apply.

```tsx
import { QuickPreviewComponent } from 'react-native-quick-preview'

const [visible, setVisible] = useState(false)

<QuickPreviewComponent visible={visible} onClose={() => setVisible(false)} variant="sheet">
  <Card />
</QuickPreviewComponent>
```

| Prop | Description |
| --- | --- |
| `visible` | `boolean`, **required**. Whether the preview is shown. |
| `onClose` | `() => void`, **required**. Called when the preview asks to close: a backdrop tap (unless `dismissOnBackdropPress` is `false`), a swipe down on the sheet, Android back, VoiceOver's escape gesture, Escape on the web, or a menu action. The component doesn't hide itself: set `visible` to `false` here. |
| `portal` | `boolean`, default `true`. Render into the `PreviewProvider` overlay above the app. `false` renders it in place, e.g. inside your own full-screen overlay. With no `PreviewProvider` above, it renders in place either way. |
| `children` | `ReactNode`, **required**. The preview content. |
| any `present()` option | `variant`, `size`, `actions`, `colorScheme`, … |

It doesn't announce opening or closing, and it closes without an exit animation (see [Limitations](#limitations)).

### Exports

| Export | Purpose |
| --- | --- |
| `PreviewProvider` | Hosts the preview layer; mount at the root, and again inside a native modal. Optional `defaultOptions` and `labels` props |
| `useQuickPreview` | Controller from React context (throws outside the provider) |
| `QuickPreview` | Static controller handle (safe no-op before mount) |
| `QuickPreviewPressable` | Long-press-to-preview wrapper with tap-through |
| `QuickPreviewScrollView` | ScrollView for scrollable preview content |
| `QuickPreviewComponent` | Controlled preview: you own `visible` (see below) |

TypeScript types: `QuickPreviewOptions`, `QuickPreviewVariant`, `QuickPreviewSize`, `QuickPreviewController`, `QuickPreviewAction`, `QuickPreviewActionGroup`, `QuickPreviewMenuItem`, `QuickPreviewColorScheme`, `QuickPreviewOrigin`, `QuickPreviewLabels`.

## Accessibility

A long-press is hard to perform with VoiceOver or TalkBack, so `QuickPreviewPressable` exposes the peek as an accessibility action. Screen-reader users get **"Show preview"** (rename it for the whole app with `labels`, below, or per item with `accessibilityPreviewLabel`) next to the normal activate action, which runs `onPress`. On the web, Enter or Space runs `onPress` (gesture-handler 2.19 or later) and the context menu (right-click, the menu key or Shift+F10) opens the preview.

Also:
- `present()` and `QuickPreviewPressable` announce opening ("Product opened", from the `accessibilityLabel` option or the `QuickPreviewPressable`'s own label, or "Quick preview opened") and closing ("Quick preview closed") via `AccessibilityInfo.announceForAccessibility`. `labels.opened` and `labels.closed` change the wording. `QuickPreviewComponent` doesn't announce.
- While open, focus stays inside the preview: on iOS through `accessibilityViewIsModal`, on Android by hiding the app behind it from TalkBack, on the web by making the app `inert`. When it closes, focus goes back to the `QuickPreviewPressable` (on the web, to whatever had it).
- The backdrop is an accessible "Close preview" button (`labels.closePreview`). The Android back button, VoiceOver's escape gesture and, on the web, Escape close the preview, including `QuickPreviewComponent`, even when the backdrop doesn't.
- Action rows are `menuitem`s (`button`s on the web) with their titles as labels, and disabled rows report it.

**Translating what screen readers say.** The library's own words are English by default. Pass the ones you translate as `labels` on `PreviewProvider`; the rest stay English. A provider nested inside a modal uses its parent's `labels` unless it sets its own.

```tsx
<PreviewProvider
  labels={{
    preview: 'Förhandsvisning', // a preview without its own accessibilityLabel
    opened: name => `${name} öppnad`, // announced on open
    closed: 'Förhandsvisning stängd', // announced on close
    closePreview: 'Stäng förhandsvisning', // the backdrop's button
    showPreview: 'Visa förhandsvisning', // QuickPreviewPressable's action
  }}
>
```

## Example app

The [repo](https://github.com/Hashtagsmile/react-native-quick-preview) contains an Expo example app with seven real-world screens: a social feed, a shop, a music list, a chat with link previews, a map with places, a team directory and a file browser. To run it:

```bash
git clone https://github.com/Hashtagsmile/react-native-quick-preview.git
cd react-native-quick-preview
npm install
npm run build
npm run example
```

The example app is on **Expo SDK 58** (React Native 0.88, Reanimated 4.7, Gesture Handler 3) and runs in Expo Go on iOS and Android. See its [recording guide](https://github.com/Hashtagsmile/react-native-quick-preview/blob/main/apps/expo-quick-preview-example/RECORDING.md) if you want to reproduce the demo GIFs.

## Compatibility

| | Status |
| --- | --- |
| **Platforms** | iOS and Android (identical rendering — it's pure JS/Reanimated) |
| **Expo** | Works in Expo Go and dev clients. No config plugin, no prebuild, no native module. |
| **Bare React Native** | Supported (configure the Reanimated Babel plugin yourself). |
| **New Architecture** | Supported. Tested on RN 0.88 + Reanimated 4.7 + Gesture Handler 3 (Expo SDK 58), and RN 0.81 + Reanimated 4 (Expo SDK 54). |
| **Old Architecture** | Supported via Reanimated 3. |
| **Web (react-native-web)** | Not a target, but mouse and keyboard work: the context menu (right-click, the menu key or Shift+F10) on a `QuickPreviewPressable` opens its preview, Enter or Space runs `onPress` (gesture-handler 2.19 or later), menu rows, the backdrop and taps inside the preview take clicks, and Escape closes it. Checked with react-native-web 0.21 on Expo SDK 58 (and earlier on SDK 54). Mouse long-press and swipe aren't tested. Focus handling is under [Accessibility](#accessibility). |

## Limitations

Be clear-eyed about what this is and isn't:

- **It's a re-creation, not the native OS peek.** On iOS, `react-native-ios-context-menu` and Expo Router's `Link.Preview` use the system `UIContextMenuInteraction` (system blur, morph, tuned haptics). This library re-creates that feel (grow-from-item, menu) with Reanimated. It's close, not pixel-identical. If you're iOS-only and want native fidelity, use one of those instead (see [Why use it](#why-use-it)).
- **The menu is one level.** Rows can be grouped into sections, but there are no submenus.
- **No selection haptics while sliding.** The native menu ticks as the finger crosses rows; here only `onLongPressStart` is a hook for haptics.
- **Haptics aren't automatic.** Native context menus fire system haptics for free; here you wire them via `onLongPressStart` (one line — see `QuickPreviewPressable`).
- **One preview at a time.** Calling `present()` while a preview is open replaces it, content and options; previews don't stack.
- **Light theme by default.** Opt into `colorScheme: 'system'` (or `'dark'`). The default stays light so upgrading from 2.0 doesn't change your app's look.
- **Requires the peer setup.** Without `GestureHandlerRootView` + `PreviewProvider`, or with a missing Reanimated Babel plugin, it won't work. Expo apps get the Babel plugin automatically.
- **The headless `QuickPreviewComponent` closes instantly.** It unmounts as soon as `visible` turns false, so it has no exit animation. The provider-based API (`QuickPreviewPressable`, `present()`) animates out.

## Versioning

This package follows semver. Release notes live in the [CHANGELOG](https://github.com/Hashtagsmile/react-native-quick-preview/blob/main/CHANGELOG.md).

Heads up if you're coming from 1.x: version 2.0.0 replaced the old `<QuickPreview visible onClose>` component with the provider + controller architecture described above. v1 code will not compile against v2. The changelog has migration notes.

## License

MIT © Oliver Lindblad
