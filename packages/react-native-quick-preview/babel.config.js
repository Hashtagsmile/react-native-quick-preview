// Used by Jest only. `bob build` ignores this file and compiles lib/ with its
// own preset (react-native-builder-bob/babel-preset). Jest uses React Native's
// preset because that is what an app's Metro applies to src/, the entry React
// Native resolves.
module.exports = {
  presets: ['module:@react-native/babel-preset'],
}
