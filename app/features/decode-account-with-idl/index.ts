// Reaches the `@codama/dynamic-parsers` decode engine. Import it from a route segment or through `React.lazy`,
// never statically from `app/address/[address]/layout.tsx`, which every address page loads.
export { matchesCodamaAccount } from './lib/decode-codama-account';
export { CodamaAccountCard } from './ui/CodamaAccountCard';
