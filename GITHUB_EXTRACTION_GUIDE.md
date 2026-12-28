# Upload from Android

This update changes the database, so the database is updated before the code is pushed.
Back up your production database first (your database host's dashboard usually has a backup option).

1. In your repository on GitHub: Settings > Secrets and variables > Actions > New repository secret.
   Name `DATABASE_URL`, value: your production database connection string (the external one).
2. Add file > Upload files. Choose VYRAL-update.zip and commit.
3. Open `.github/workflows/extract.yml` (or create it), replace everything with the block below and commit.
4. Actions > Extract update > Run workflow.

```yaml
name: Extract update
on: workflow_dispatch
permissions:
  contents: write
jobs:
  extract:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: |
          unzip -o VYRAL-update.zip -x '.github/*'
          rm VYRAL-update.zip
      - run: npm ci
      - run: npx drizzle-kit migrate
        env:
          DATABASE_URL: ${{ secrets.DATABASE_URL }}
      - run: |
          git config user.name github-actions
          git config user.email github-actions@github.com
          git add -A
          git commit -m "Apply VYRAL update"
          git push
```

If the database step fails, nothing is pushed. Send me the error from the log.
If the push is refused: Settings > Actions > General > Workflow permissions > Read and write.
The ZIP holds only changed and new files. Edits you made to those files since your original ZIP are overwritten.
