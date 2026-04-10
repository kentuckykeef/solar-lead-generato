# Solar Leads — Cold Call List Builder

A Next.js web app that takes raw Companies House data, classifies solar companies as leads, and automatically finds their phone numbers using Claude AI + web search.

---

## Deploy to Vercel (step by step)

### 1. Get the files onto your computer
Download or clone this folder to your machine.

### 2. Push to GitHub
1. Go to github.com and create a **new repository** called `solar-leads-app`
2. Open a terminal in this folder and run:
```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/solar-leads-app.git
git push -u origin main
```

### 3. Deploy on Vercel
1. Go to **vercel.com** and sign in
2. Click **"Add New Project"**
3. Click **"Import"** next to your `solar-leads-app` repo
4. Under **"Environment Variables"**, add:
   - **Key:** `ANTHROPIC_API_KEY`
   - **Value:** your API key from console.anthropic.com
5. Click **"Deploy"**

That's it. Vercel gives you a live URL like `solar-leads-app.vercel.app`.

---

## Run locally (for testing)

```bash
npm install
cp .env.local.example .env.local
# Edit .env.local and add your real API key
npm run dev
```

Open http://localhost:3000

---

## How to use

1. Go to **Companies House** (find-and-update.company-information.service.gov.uk)
2. Search for SIC code **43210** (electrical installation), filter by incorporation date
3. Copy the results text
4. Paste into the app and click **Run Analysis**
5. Claude classifies all companies, then searches for phone numbers automatically
6. Click **Export CSV** to download your lead list

---

## Notes
- Companies with no phone found are still included in the CSV, flagged in the Notes column
- The app runs 3 phone searches at a time (parallel)
- This is completely separate from any other Vercel projects you have
