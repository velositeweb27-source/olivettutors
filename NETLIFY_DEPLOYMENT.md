# Hosting Olivet Tutors on Netlify + Google Sheets

This application is pre-configured for **Netlify** (`netlify.toml` + `netlify/functions/api.ts`) with **Google Sheets + Google Apps Script** (`google-apps-script/Code.gs`) as the permanent database.

---

## Step 1: Deploy the Google Sheets Backend (`Code.gs`)
1. Open [Google Sheets](https://sheets.google.com) and create a new spreadsheet named **`Olivet Tutors Academy DB`**.
2. Go to **Extensions → Apps Script** and replace `Code.gs` with the contents of `google-apps-script/Code.gs` from this project.
3. In Apps Script **Project Settings → Script Properties**, add:
   - `GAS_SHARED_SECRET` = a strong random passphrase (e.g. 32 characters).
4. Click **Deploy → New deployment → Web app**:
   - **Execute as:** `Me`
   - **Who has access:** `Anyone`
5. Copy the deployed Web App URL (`https://script.google.com/macros/s/.../exec`).
6. *(Optional)* In the Apps Script editor, select `installDailyReminderTrigger` and click **Run** once to enable daily 9:00 AM scheduled fee reminders.

---

## Step 2: Deploy to Netlify
1. Push this repository to **GitHub** (or GitLab / Bitbucket).
2. In **Netlify**, click **Add new site → Import an existing project** and select your repository.
3. Netlify automatically detects `netlify.toml`:
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
   - **Functions directory:** `netlify/functions`
4. Before or right after deploying, go to **Netlify Site Configuration → Environment Variables** and add:
   - `GAS_WEB_APP_URL` = your Google Apps Script `/exec` URL from Step 1
   - `GAS_SHARED_SECRET` = the exact passphrase you set in Apps Script Script Properties
   - `SESSION_SECRET` = a random 32+ character string (keeps admin sessions valid across serverless invocations)
5. Trigger a redeploy (**Deploys → Trigger deploy → Deploy site**) if you added environment variables after the first build.

---

## Step 3: First-Run Admin Setup & Android PWA Install
1. Visit your live `https://<your-site>.netlify.app` URL.
2. Because `GAS_WEB_APP_URL` is configured, it connects automatically to your Google Sheet and initializes all **13 worksheets** (`Students`, `Courses`, `Enrollments`, `Batches`, `Fees`, `Payments`, `Attendance`, `Timetable`, `Reminders`, `Expenses`, `Settings`, `AdminUsers`, `ActivityLogs`).
3. Create your initial Administrator username and password (hashed using salted SHA-256 inside `AdminUsers`).
4. On Android Chrome, tap **Install App** in the top header (or Chrome menu → **Add to Home screen**) to install Olivet Tutors as a standalone app.
