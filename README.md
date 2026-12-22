# Dad, How Does It Work? / พ่อ อันนี้ทำงานยังไง?

3D mechanism explainer. See `CLAUDE.md` and `docs/SPEC.md`.

```
npm run dev | build | test | test:e2e | lint
```

Deploy: Cloudflare Pages, build `npm run build`, output `dist`, env `NODE_VERSION=22`.

## Tests with less CPU

Headless Chromium renders WebGL on the CPU. With Chrome installed, `PW_GPU=1 npx playwright test`
(PowerShell: `$env:PW_GPU=1; npx playwright test`) uses the real GPU instead; a window opens while it runs.
