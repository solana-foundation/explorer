// An explicit reporter list turns off Vitest's implicit github-actions reporter, so CI lists it here.
export const reporters = process.env.GITHUB_ACTIONS === 'true' ? ['default', 'github-actions'] : ['default'];
