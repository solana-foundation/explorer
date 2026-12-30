# GitHub Queries

The commands that steps B and F of [`SKILL.md`](../SKILL.md) name.

## Fetch the Greptile general comment

General PR comments are issue comments. Greptile may update one summary comment repeatedly, so the filter selects by `updated_at` instead of `created_at`. It prints nothing if Greptile has not commented.

```bash
set -o pipefail
gh api --paginate "repos/solana-foundation/explorer/issues/<PR_NUMBER>/comments?per_page=100" --slurp \
  | jq 'add
    | map(select(.user.login == "greptile-apps[bot]" or .user.login == "greptile-apps-staging[bot]"))
    | sort_by(.updated_at)
    | last // empty
    | {author: .user.login, updated_at, body}'
```

## Fetch unresolved review threads

`greptileOnly` is true when every comment in the thread is from a Greptile bot account. It is false for a thread with more comments than one page holds, because the rest could include a person's.

`--paginate` follows `pageInfo.endCursor` until `hasNextPage` is false. It requires the cursor variable to be named `$endCursor`, and the threads' `pageInfo` to come before `nodes`.

```bash
gh api graphql --paginate -F owner=solana-foundation -F repo=explorer -F number=<PR_NUMBER> \
  --jq '.data.repository.pullRequest.reviewThreads.nodes[] | select(.isResolved | not)
    | {id, greptileOnly: ((.comments.pageInfo.hasNextPage | not) and all(.comments.nodes[]; .author.login == "greptile-apps" or .author.login == "greptile-apps-staging")), comments: .comments.nodes}' \
  -f query='
query($owner: String!, $repo: String!, $number: Int!, $endCursor: String) {
  repository(owner: $owner, name: $repo) {
    pullRequest(number: $number) {
      reviewThreads(first: 100, after: $endCursor) {
        pageInfo { hasNextPage endCursor }
        nodes {
          id
          isResolved
          comments(first: 100) {
            pageInfo { hasNextPage }
            nodes { body path author { login } }
          }
        }
      }
    }
  }
}'
```

No output means zero unresolved threads only when the command exits with 0.

## Reply to a thread

The quoted heredoc keeps apostrophes and backticks in the answer literal.

```bash
gh api graphql -f thread=<THREAD_ID> -F body=@- -f query='
mutation($thread: ID!, $body: String!) {
  addPullRequestReviewThreadReply(input: {pullRequestReviewThreadId: $thread, body: $body}) { comment { url } }
}' <<'EOF'
<ANSWER>
EOF
```

## Resolve threads

```bash
gh api graphql -f query='
mutation {
  t1: resolveReviewThread(input: {threadId: "<THREAD_ID_1>"}) { thread { id isResolved } }
  t2: resolveReviewThread(input: {threadId: "<THREAD_ID_2>"}) { thread { id isResolved } }
}'
```
