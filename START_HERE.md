# VolunteerConnect — how to run it

This folder is ready to run. It is already connected to our Supabase database
(the settings are in the `.env` file), so you do **not** need to set up a database.

## 1. Install Node.js (once)

Download the **LTS** version from https://nodejs.org and install it (version 18 or newer).
Check it worked by opening a terminal and running:

```bash
node -v
```

## 2. Install the project's packages (once)

Open a terminal **inside this folder** (`VolunteerConnect`) and run:

```bash
npm install
```

This downloads about 240 MB and takes 1–3 minutes.

- **Windows:** in File Explorer, open this folder, click the address bar, type `cmd` and press Enter.
- **Mac:** right-click the folder in Finder → *New Terminal at Folder*
  (or open Terminal and type `cd ` then drag the folder into the window and press Enter).

## 3. Start the app

```bash
npm run dev
```

Open **http://localhost:5173** in Chrome. Keep the terminal open while using the app;
press **Ctrl + C** in it to stop.

To open it from another laptop on the same Wi-Fi, use `npm run dev:lan` instead and open
the **Network** address it prints.

## 4. Sign in with a demo account

All demo accounts use the password **`Demo@1234`**.

| Email | Role |
|---|---|
| `volunteer@example.com` | Volunteer (Aarav) |
| `coordinator@example.com` | Coordinator (Green Earth Foundation) |
| `admin@example.com` | Admin |
| `applicant@example.com` | Volunteer with a pending organisation request |

## Troubleshooting

| Problem | Fix |
|---|---|
| `npm` or `node` is "not recognized" / "command not found" | Install Node.js (step 1), then close and reopen the terminal |
| "Connect VolunteerConnect to Supabase" page | The `.env` file is missing — make sure it was copied with the folder (it is a hidden file) |
| Port 5173 already in use | Vite will pick another port (e.g. 5174); use the address it prints |
| The demo event is no longer "live" | Ask the project owner to re-run `supabase/seed_demo.sql` in Supabase |
| `npm install` fails | Delete the `node_modules` folder (if any) and run `npm install` again |

Run the automated tests (optional): `npm test`
