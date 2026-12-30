# Contributor's Guide

Thank you for your interest in contributing to the Solana Explorer project! This guide will help you understand how to contribute effectively, including testing protocol integrations, ensuring CI/CD passes, and reporting bugs and security vulnerabilities.

_Please do not submit trivial drive-by PRs — copyright bumps, whitespace tweaks, single-character fixes, one-off CI workflow changes, or dependency upgrades — unless they fix a bug or improve performance._ If you have small changes you would like to see addressed, please file an issue instead. Thank you.

## Table of Contents

- [Getting Started](#getting-started)
- [Signed Commits](#signed-commits)
- [Development Environment](#development-environment)
- [Testing Protocol Integrations](#testing-protocol-integrations)
- [CI/CD Requirements](#cicd-requirements)
- [Bug Reporting](#bug-reporting)
- [AI Use](#ai-use)
- [Pull Request Process](#pull-request-process)

## Getting Started

1. Fork the repository
2. Clone your fork: `git clone https://github.com/YOUR-USERNAME/explorer.git`
3. Install dependencies: `pnpm i --frozen-lockfile`
4. Set up commit signing as described in [Signed Commits](#signed-commits)
5. Create a new branch for your feature: `git checkout -b feature/your-feature-name`

> **Important Note**: Wallet connection is intentionally scoped to the interactive IDL feature (executing program instructions defined by Anchor or Codama IDLs). PRs that broaden wallet adapter usage, add new wallet-connected flows, or introduce general transaction-signing UI elsewhere will not be accepted. Please check with maintainers before starting related work.

## Signed Commits

GitHub merges a pull request into `master` only when every commit in it has a verified signature. The `Commit-Signature-Check` CI job fails on an unverified commit, so you can fix it before review.

1. Create a GPG or SSH signing key and add it to your GitHub account, as described in [Managing commit signature verification](https://docs.github.com/en/authentication/managing-commit-signature-verification).
2. Sign every commit in your clone: `git config commit.gpgsign true`

To sign commits that you already pushed, rewrite them and force-push:

```bash
git rebase -f -S <parent-of-oldest-unsigned-commit>
git push --force-with-lease
```

The `pre-push` hook in [`.githooks`](./.githooks) fails when a pushed commit has no signature. Otherwise the hook runs the full CI pipeline with `pnpm check`. Enable it with `git config core.hooksPath .githooks`. The hook checks only that a signature exists. Only GitHub checks that the signature is verified.

## Development Environment

This project uses:

- Next.js 16.x (Turbopack)
- React 19.x
- TypeScript
- Vitest for testing
- pnpm as the package manager

New components should use Tailwind for styling. Legacy SCSS under `app/scss/` (Dashkit theme) is being phased out — only modify it when changing existing components that still depend on it.

Contributing to the Explorer requires the Node and `pnpm` versions declared in [`package.json`](./package.json) (`engines.node` and `packageManager`).
Once you have these versions installed, you can continue with the following steps.

- Copy `.env.example` into `.env` & fill out the fields with custom RPC urls \
  from a Solana RPC provider. You should not use `https://api.mainnet-beta.solana.com` \
  or `https://api.devnet.solana.com` or else you will get rate-limited. These are public \
  endpoints not suitable for application development. You must set these URLs with \
  endpoints from your own provider.

- `pnpm i --frozen-lockfile` \
  Installs project dependencies. Matches what CI runs — fails fast if `pnpm-lock.yaml` is out of date instead of silently updating it.

- `pnpm dev` \
  Runs the app in the development mode. \
  Open [http://localhost:3000](http://localhost:3000) to view it in the browser. \
  \
  The page will reload if you make edits. \
  You will also see any lint errors in the console.

- `pnpm test` \
  Runs the Vitest suite once. Use `pnpm test:watch` for the interactive watch mode. \
  A `.tsx` spec runs in jsdom and a `.ts` spec runs in node. Put `// @vitest-environment jsdom` on the first line of a `.ts` spec that renders or reads the DOM. \
  A `.test-d.ts` file under `app/` holds type tests. `pnpm test:types` checks them with `tsc`.

### Troubleshooting

Still can't run the explorer with `pnpm dev`?
Seeing dependency errors during install or first run?
Make sure your `pnpm` version matches `packageManager` in `package.json`, `git stash` your changes, then reset to master with `rm -rf node_modules && git reset --hard HEAD`.
Now running `pnpm i --frozen-lockfile` followed by `pnpm dev` should work. If it is working, don't forget to reapply your changes with `git stash pop`.

## Testing Protocol Integrations

For non-protocol changes, follow the test patterns near the file you're modifying (`__tests__/` next to the code). The remainder of this section covers the additional requirements for protocol integrations.

When integrating new protocols or modifying existing ones, comprehensive testing is required to ensure the UI correctly displays protocol data.

### UI Testing Requirements

For protocol integrations, tests must verify that the specific protocol data is correctly rendered in the UI by inspecting the rendered HTML. Mock external dependencies with `vi.mock` (Vitest); the Lighthouse suite below shows the pattern.

#### Example: Lighthouse Test Suite

The Lighthouse test suite at the path below illustrates the pattern:

- `app/features/decode-instruction-lighthouse/ui/__tests__/LighthouseDetailsCard.test.tsx`

This test suite demonstrates:

1. How to mock dependencies for isolated testing
2. How to verify that protocol-specific data is correctly rendered in the UI
3. How to test different instruction types and their rendering
4. How to use data-testid attributes to select and verify specific UI elements

Here's a simplified example from the Lighthouse tests:

```typescript
it('renders Assert Sysvar Clock instruction', () => {
    const ix = {
        data: Buffer.from([15, 0, 0, 166, 238, 134, 18, 0, 0, 0, 0, 3]),
        keys: [],
        programId: new PublicKey('L2TExMFKdjpN9kozasaurPirfHy9P8sbXoAN1qA3S95'),
    };

    render(<LighthouseDetailsCard ix={ix} {...defaultProps} />);

    // Verify the component renders the correct title
    expect(screen.getByText('Lighthouse: Assert Sysvar Clock')).toBeInTheDocument();

    // Verify specific data fields are rendered correctly
    const ixArgs0a = screen.getByTestId('ix-args-0-1');
    expect(ixArgs0a).toHaveTextContent('logLevel');
    expect(ixArgs0a).toHaveTextContent('number');
    expect(ixArgs0a).toHaveTextContent('0');

    const ixArgs0b = screen.getByTestId('ix-args-0-2');
    expect(ixArgs0b).toHaveTextContent('assertion');
    expect(ixArgs0b).toHaveTextContent('Slot');

    // More assertions...
});
```

#### Data-Testid Attributes

Follow the pattern used in the Lighthouse integration by adding `data-testid` attributes to your components to make them easily selectable in tests, for example:

```tsx
<tr data-testid={`ix-args-${baseKey}`}>
    <td>{fieldName}</td>
    <td>{fieldType}</td>
    <td className="text-lg-end">{fieldValue}</td>
</tr>
```

## CI/CD Requirements

All contributions must pass CI/CD checks before requesting a review. The project uses GitHub Actions for continuous integration and deployment.

### CI Workflow

The CI workflow (`ci.yaml`) runs on every pull request and must pass before review. To reproduce the workflow locally without pushing, run it with [`act`](https://github.com/nektos/act).

### Requirements Before Requesting Review

1. **All CI/CD Checks Must Pass**: Ensure all GitHub Actions workflows complete successfully
2. **Screenshots Required**: For protocol screens, include screenshots in your PR description showing the UI rendering of the protocol data
3. **Test Coverage**: Ensure your changes are covered by tests, especially for protocol integrations

### Running Tests Locally

Before submitting a PR, run tests locally to ensure they pass:

```bash
# Run tests in watch mode during development
pnpm test:watch

# Build the packages, then run the package tests and the app specs
pnpm test
```

## Bug Reporting

### Security Vulnerabilities

Please do NOT report security vulnerabilities publicly on GitHub Issues. Instead, email disclosures@solana.org — this includes bugs relating to Solana Verify (aka Verified Builds) as well as any other security issues.

### Non-Security Bugs

For non-security bugs, please use GitHub Issues with the following information:

- Clear description of the issue
- Steps to reproduce
- Expected vs. actual behavior
- Screenshots if applicable
- Environment information (browser, OS, etc.)

## AI Use

You may use AI-assisted tools. Review the generated code, understand its behavior, and run the same checks expected of any other contribution.

If you are building with AI on Solana, check out the [Solana Dev Skill](https://github.com/solana-foundation/solana-dev-skill) or the [Solana MCP](https://mcp.solana.com/) to aid in your work. The Explorer also serves its own MCP endpoint at [explorer.solana.com/mcp](https://explorer.solana.com/mcp) for inspecting on-chain entities. This repository ships [`AGENTS.md`](./AGENTS.md) and skills under [`.agents/skills/`](./.agents/skills/) that carry the repo's conventions, code style, and writing contract; point your tooling at them rather than rediscovering the codebase from scratch.

Ensure that the generated code adheres to the project's coding standards and best practices. Maintainers can close PRs if they appear to be low-effort AI slop. In particular, audit your changes for the following AI code smells that increase maintenance burden:

- Comments that explain why the _previous_ behavior was wrong and the new behavior is correct. This can be helpful context for reviewers as a GitHub comment in the review, but we do not need a history of every code change living in the codebase.
- Large blocks of comments with a high density of technical jargon. Comments should be distilled to clearly explain _why_ this code is doing something (if it is not obvious), not _what_ (the code should speak for itself).
- Drive-by refactoring of code that is not relevant to the actual change being made.

Be especially careful with AI-generated tests here. A test that asserts a protocol card renders is worthless if it would pass with an empty card. Assert the specific field values the card shows, as described in [Testing Protocol Integrations](#testing-protocol-integrations), and make sure the test fails when the parser returns wrong data.

You must be able to explain every line of your diff without an LLM. Reviewers may ask a pointed question about any part of the change; if the answer is pasted from a model or does not come, the PR is closed.

Tool attribution left in a PR (a `Generated with Claude Code` footer, a `Co-Authored-By: Claude` trailer, a `cursor/` or `codex/` branch, and the like) tells us the submission was opened without being read. Remove it before requesting review.

### Communication

When maintainers ask questions or suggest changes, do not relay the question to an LLM and paste its answer back. Distilling what the tool produced is what makes your contribution valuable.

## Pull Request Process

1. Create a branch with a descriptive name using a conventional prefix — `feat/...`, `fix/...`, `chore/...`, or `hotfix/...` (e.g. `feat/your-feature`)
2. Make your changes, following the code style guidelines
3. Add tests for your changes
4. Push your changes and create a pull request
5. Fill in every applicable section of the pull request template; mark inapplicable sections as N/A or leave them blank
6. Include screenshots — required for protocol screens, recommended for other UI changes
7. Resolve every Greptile comment with a code fix or an explanation of why no change is needed
8. Request review ONLY after CI/CD has passed, screenshots have been uploaded, and Greptile comments are resolved
