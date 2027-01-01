# GitHub builder tools

AI Space can use a visitor-authorized GitHub connection as its first software-building toolset. This is a browser-side integration with the GitHub REST API, not a hosted backend.

## Connect

1. Open AI Space and enter the AI Space workspace.
2. Open **Create a fine-grained token** in the GitHub connection panel.
3. Select only the repositories AI Space should work with (start with the AI Space repository).
4. Grant these repository permissions:
   - **Metadata:** Read-only (required by GitHub).
   - **Contents:** Read and write.
   - **Actions:** Read-only (for build/test results).
   - **Pull requests:** Read and write (only if you want AI Space to open pull requests).
   - **Issues:** Read-only to receive PR discussion comments; grant **Read and write** only if you want AI Space to post mission messages. GitHub uses the Issues permission for PR conversation comments.
5. Copy the token into the GitHub connection field in AI Space and select **Connect GitHub**.

The token is validated directly against GitHub before it is stored. AI Space keeps it in this browser tab's `sessionStorage`; it is not placed in chat messages, model prompts, local persistent memory, or public repository files. It remains available after a page reload in the same tab and is cleared when the tab session ends or the visitor disconnects. The token is sent directly to `api.github.com` in the Authorization header.

## Available actions

| Tool | What it does | Permission |
| --- | --- | --- |
| `github_connection_status` | Check whether GitHub is connected and identify the account. Never returns the token. | No repository scope beyond token validation |
| `github_list_repositories` | List up to 30 accessible repositories and basic metadata. | Metadata read |
| `github_list_files` | Inspect up to 200 file paths and blob identifiers from a repository branch. | Contents read |
| `github_get_file` | Read a bounded text file and return its blob SHA. | Contents read |
| `github_create_branch` | Create a branch from an existing base branch. | Contents write |
| `github_write_file` | Create or update one text file and commit it. | Contents write |
| `github_commit_files` | Commit up to eight related text files atomically on a feature branch. Blocks secret file paths. | Contents write |
| `github_create_pull_request` | Open a pull request from a feature branch; never merges it. | Pull requests write |
| `github_list_workflow_runs` | Read recent GitHub Actions runs and their conclusions. | Actions read |
| `github_mission_channel_status` | Read the visitor-configured PR, mission ID and approved account list. | None |\n| `github_list_pr_mission_comments` | Read bounded conversation comments from one exact pull request. | Issues read |
| `github_read_pr_mission_log` | Validate messages for one exact mission and owner-approved author allowlist. | Issues read |
| `github_post_pr_mission_comment` | Post one structured mission message to one exact pull request after visitor confirmation. | Issues write |

Repository-changing tools, pull request creation and PR-comment posting are marked irreversible in the runtime and require visitor confirmation. AI Space should create a feature branch first, read existing files, describe the exact repository/branch/paths/changes, and wait for confirmation. Related files can be committed atomically in one feature-branch commit. It should inspect Actions results after the commit and report only the result actually returned by GitHub. Opening a pull request does not merge it; review and merge remain a separate owner decision.

## Important boundaries

- Tool calls are made by the visitor's browser directly to the fixed GitHub API origin. The token is never accepted as a model tool argument and is never returned by an action.
- Repository names, metadata and any file content that AI Space reads are sent to the visitor's selected model provider as part of the current assistant turn. Do not connect repositories or read files containing secrets, private keys, credentials, production environment files or data the visitor does not want to share with that provider.
- Disconnecting removes the token from the current tab's session storage. Visitors can also revoke the fine-grained token in GitHub settings.
- The integration reads and writes text files, creates branches, inspects CI runs and can read/post comments on an exact pull request. PR comments are public and persistent in a public repository; never use them for secrets or private mission content. It does not provide an arbitrary shell, run commands locally, browse arbitrary websites, or bypass repository permissions.
- A GitHub Actions run may be triggered by a commit only if the repository already has a workflow configured for that event. AI Space does not claim a build passed until it reads a successful run.
- Large files, binary files, inaccessible repositories, missing scopes, rate limits and GitHub API errors are reported as failures; they are not silently bypassed.
