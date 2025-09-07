# ATS Resume Aligner PRO — Netlify + CloudConvert

**New features**
- Job Description field (prominent)
- Job Feed timeframe selector: Past 24h, Last 2 days, Past 7 days
- Keyword search like LinkedIn (comma/space separated, OR matching)
- Default location = browser country (best-effort)
- ATS keyword audit & score
- Generate & auto-download resume/cover in **.doc** (one click), plus preview & manual download (.docx or .doc)

## Netlify setup
- Set env var: `CLOUDCONVERT_API_KEY` in Site settings → Environment variables
- Build command: `npm run build`
- Publish: `dist`
- Functions: `netlify/functions`

## Local dev
```bash
npm install
npm run dev
# or with functions:
npm i -g netlify-cli
netlify dev
```
