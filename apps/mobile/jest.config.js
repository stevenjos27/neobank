/**
 * Mobile's tests run under jest-expo, with mobile's OWN Jest (29.7, which
 * jest-expo 57 is built for). The root's Jest 30 never sees this file:
 * nx.json excludes apps/mobile from the Jest plugin's inference.
 *
 * Jest does not read tsconfig `paths`, so every workspace alias mobile uses is
 * mapped here as well, to the same source file tsconfig.json points at. Two
 * declarations of one alias is a drift risk; the diagnostics screen test
 * renders code that imports both aliases, so a mapping that disagrees with
 * tsconfig fails there rather than silently.
 *
 * jest-expo installs Expo's runtime globals (its setup requires
 * expo/src/winter), so tests here use Expo's TextDecoder polyfill — the same
 * one Hermes uses on the phone — not Node's.
 *
 * testTimeout 15 s, not Jest's 5 s default: React Native loads FlatList and
 * its dependencies lazily, on first render, and with no transform cache (CI)
 * Babel compiles them inside whichever test renders a list first. Measured
 * 9 Dec: 3.4–3.6 s on an M-series Mac with --no-cache (about 0.2 s warm),
 * and over 5 s on GitHub's runner, where two suites timed out. Assertions
 * still fail fast: findBy* gives up after 1 s with a readable message, so
 * this limit only bounds a test stuck outside any assertion.
 */
module.exports = {
  preset: 'jest-expo',
  testTimeout: 15000,
  moduleNameMapper: {
    '^@neobank/utils$': '<rootDir>/../../libs/utils/src/index.ts',
    '^@neobank/contracts$': '<rootDir>/../../libs/contracts/src/index.ts',
  },
};
