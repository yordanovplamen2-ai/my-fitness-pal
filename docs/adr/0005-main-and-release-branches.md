# Main and release branches

Nothing enters `main` or `release` without a pull request and passing checks. `main` deploys to the test site automatically. `release` holds what users have and deploys only by a manual action, which tags the version. Urgent fixes branch from `release` and are merged back into `main`.
