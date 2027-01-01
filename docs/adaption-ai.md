# Connecting Adaption AI to AI-Space

AI-Space supports a bounded GitHub coding workflow, but this repository does not
install or authorize the Adaption AI GitHub App for you. Adaption must offer a
GitHub integration that can access repository files, write to a branch and create
pull requests. Confirm the exact Adaption product and GitHub App publisher in
Adaption's own official connection flow; do not install an app based only on a
similar name.

## What the repository supports

AI-Space's browser-side GitHub builder can list repositories and bounded file
paths, read text files, create feature branches, write and commit files, open
pull requests, and inspect Actions runs. Writes and pull request creation require
runtime confirmation. It does not merge pull requests or deploy production.

The GitHub mission-comment channel is a separate, optional collaboration path.
It requires an exact PR and mission configuration plus an allowlist of distinct
GitHub accounts. It is not a live chat connection and does not authenticate
which AI model wrote a message.

## Connect Adaption through its official GitHub integration

1. In Adaption AI, open its GitHub/repository connection setting and start the
   GitHub authorization flow. Verify the app's exact name and publisher on the
   GitHub approval screen before continuing. Choose the `Kalamawojoshbright`
   account/owner and, if offered, **Only select repositories** → select
   `AI-Space`. AI-Space cannot approve OAuth or change account permissions on
   your behalf.
2. Grant only the repository permissions needed for the planned work:

   | Permission | Access | Why |
   | --- | --- | --- |
   | Metadata | Read-only (GitHub-required) | Identify the repository |
   | Contents | Read and write | Read source and commit work to a feature branch |
   | Pull requests | Read and write | Create and inspect pull requests |
   | Actions | Read-only, optional | Check CI results |

3. Do not grant repository administration, organization administration,
   secrets, deployments, Actions write, or workflow write for ordinary code
   changes. If Adaption needs to edit `.github/workflows/`, stop and assess that
   separately; workflow changes can execute code with repository privileges.
4. If the integration is already installed, review it under GitHub **Settings**
   → **Applications** → **Installed GitHub Apps** → **Configure**. Check
   repository access is limited to `Kalamawojoshbright/AI-Space`; revoke access
   there if you no longer want Adaption connected. If this is an organization
   installation, an organization owner may need to approve it.
5. After GitHub returns to Adaption, confirm the repository is listed as
   connected in Adaption. Ask it to work on a new feature branch, create a draft
   pull request if supported, and report the branch and PR URL.
6. Review the diff and Actions results yourself. Merge only after your review.

The exact app name, permissions and selection screen are controlled by Adaption
and GitHub and may change. If Adaption does not offer a GitHub App or repository
connection, this repository cannot create that integration by itself. Do not
paste a GitHub token or other credential into a chat prompt.

## Use the AI-Space GitHub builder instead

For AI-Space's own builder, create a fine-grained personal access token in GitHub
and select only the AI-Space repository. Grant Metadata read-only and Contents
read/write. Add Pull requests read/write to open PRs and Actions read-only only
if you want CI inspection. Connect it in AI-Space's GitHub Tools panel. The
token remains in the current browser tab's session storage; disconnect it when
finished and revoke it in GitHub settings when no longer needed. See
[GitHub builder setup and security](github-builder.md).
