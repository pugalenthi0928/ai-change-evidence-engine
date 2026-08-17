# Change Evidence demo payments API

A deliberately small Node.js service used to generate real GitHub change and CI evidence for the AI Change Evidence Engine. The business logic is transparent and non-production: it flags a few phrases for manual review and explains the exact matched terms.

## Run it

```bash
npm test
npm start
curl http://localhost:3001/health
```

## Generate evidence

1. Copy this directory into its own public GitHub repository.
2. Create a branch and open a pull request using the template. Replace `LOC-0000` with an explicit change reference.
3. Configure a repository webhook pointing to the Evidence Engine `/api/webhooks/github` endpoint. Select `Pull requests`, `Pull request reviews` and `Workflow runs`, and use the same runtime secret configured in the engine.
4. Merge the pull request. GitHub sends source-authentic events; the engine verifies each HMAC, discards the raw body, stores minimal facts and correlates workflow runs by repository + head SHA.

The workflows demonstrate regression tests, CodeQL and build provenance. The engine
accepts the exact regression and CodeQL workflow names. It intentionally leaves
artefact identity incomplete because a successful workflow event alone does not
contain the immutable artefact digest. Deployment, DAST and production
verification remain visible gaps until sufficient source records exist.
