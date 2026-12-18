// Vitest's agent reporter hides console output of passing tests; an explicit list also drops the implicit github-actions reporter, so CI re-adds it.
export const reporters = process.env.GITHUB_ACTIONS === 'true' ? ['default', 'github-actions'] : ['default'];
