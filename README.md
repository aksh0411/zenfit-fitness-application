# ZENFIT

**Smart India Hackathon · Health and fitness prototype**

A student can finish a run, plan tomorrow’s meals and still have no easy way to see how often they trained or how much they slept that week. ZENFIT brings those everyday decisions into one personal record. Its aim is to make healthy routines easier to plan, track and review without requiring a wearable or a public profile.

## Try it without an account

Choose **Continue as guest** to use the dashboard, workouts, nutrition, yoga, GPS, health logs and reports without a database. On Vercel, leaving the Turso credentials unset enables a guest-only welcome screen. With accounts enabled, the same button appears alongside registration and sign-in.

Guest mode stores one shared guest profile per browser profile and site. The server sets a 24-hour guest cookie to open the pages. Fitness records remain in browser storage after exit or cookie expiry. Anyone with access to that browser can reopen them. Clearing site data, changing the site address or closing a private browsing session can make records unavailable.

In **Settings**, export an encrypted backup before changing devices or clearing guest data. Signing into an account keeps the two histories separate. To copy guest records into an account, explicitly restore the backup there. GPS maps, fonts and icons can still contact third-party providers.

## The problem we chose

Training logs, meal plans and sleep records often live in separate places. That makes even a simple question hard to answer. *In the weeks I followed my workout plan, did I also make time for sleep and regular meals?*

ZENFIT gives students, first-time exercisers and recreational athletes a way to review those habits together. Users choose what to record. A person who only wants to track water and sleep can start there and add workouts, meals or routes later.

## How the parts work together

| Area | What a person can do | Why it helps |
| --- | --- | --- |
| Dashboard | Plan a session, review weekly activity, follow goals and export a report | Compare intentions with completed work |
| Health and Body Profile | Log sleep, water, weight and height. Review a seven-night graph, longer trends and estimated BMI and BMR | See changes over time and distinguish an unlogged night from zero hours of sleep |
| Nutrition | Plan meals by date, save recipes, reuse meals and check off groceries | Turn a diet plan into a shopping list and a repeatable routine |
| Strength and workouts | Build routines, record sets, reps and weights, use a rest timer and repeat earlier sessions | Compare training sessions without relying on memory |
| GPS activity | Start a route with location permission, review distance and export the track | Keep a record of outdoor sessions when a wearable is unavailable |
| Yoga | Filter poses, follow a timer and revisit session history | Include mobility practice alongside strength and outdoor activity |
| Athletes | Enter training partner results manually for a private comparison | Compare progress without publishing a leaderboard or giving another user access |
| Settings | Manage recovery codes, revoke sessions, create encrypted backups and delete an account | Give the account holder practical controls over access and portability |

### A demonstration for judges

1. Continue as guest or create a demonstration account and save its recovery code privately. Enter two nights of sleep and today’s measurements in Health.
2. Show the sleep curve and open Body Profile. The same height and weight appear there without a second entry.
3. Schedule a strength session, log a set and complete the workout. Review the change in activity history.
4. Save a meal for tomorrow, build a grocery checklist and follow a short yoga session.
5. Export a passphrase-protected backup. Clear the demonstration guest data and restore the backup. If accounts are enabled, sign in separately to show record separation.

Use fictional data for demonstrations. ZENFIT provides estimates and habit tracking. It cannot diagnose illness, prescribe treatment or establish that one habit caused a change in another.

## Where the data goes

```mermaid
flowchart TD
    A[Browser] --> B[Dashboard, health, food, training and yoga]
    B -->|Guest| GUEST[Browser-only guest storage]
    GUEST -->|User requests export| H[Encrypted backup file]
    B -->|Signed in| C[Account-specific browser cache]
    C -->|Pending changes| D[Node.js API]
    A -->|Sign in| D
    D -->|Check session and account ownership| E{Deployment}
    E -->|Local| F[SQLite on the host computer]
    E -->|Hosted| G[Turso over HTTPS]
    D -->|Identity and saved records| B
    C -->|User requests export| H[Encrypted backup file]
```

The interface uses HTML, CSS and JavaScript. The Node.js handler checks the session before returning private pages. Account requests use JSON. Workout, measurement and latest activity batches can use Protocol Buffers. Both formats use the same account and record checks. Protocol Buffers reduce transfer size for some data and provide no encryption.

Local and hosted installations use separate databases. Hosted accounts require TURSO_DATABASE_URL and TURSO_AUTH_TOKEN. Guest mode requires neither. An existing local account does not automatically appear online. To move fitness records, create an encrypted backup in Settings, sign in to a new account on the destination and review the restore prompt before merging.

## Privacy and security

| Boundary | Protection in the prototype | Remaining responsibility |
| --- | --- | --- |
| Passwords and recovery | Passwords use scrypt with a random salt. The database stores digests of recovery codes and session tokens. Resetting a password replaces the code and ends existing sessions. | Store the recovery code privately. Email verification and multi-factor authentication are future work. |
| Sessions | HttpOnly, SameSite=Strict cookies expire after one day or 30 days with Remember me. Hosted cookies also use Secure. The API checks account ownership on writes. | Failed-attempt limits are per server instance. Shared rate limiting is needed before wider deployment. |
| Fitness records | Separate account records and an account-specific browser cache support saving and retrying edits. | The server can read synced data. The cache is unencrypted and remains after sign-out. Use a private device and clear site data after syncing on a shared computer. |
| Photos and routes | The profile photo and full GPS session history normally stay in browser storage. The latest activity can sync, including route information. | Maps, icons and fonts may contact third parties. Exported routes and CSV reports are readable files. |
| Backups and deletion | The browser derives a key with PBKDF2-SHA-256 and encrypts the backup with AES-GCM. Account deletion removes active server records and clears the current browser’s account cache. | Backups may include photos and routes. Keep the passphrase separately. Other browsers, downloaded files and provider backups require separate handling. |

## What we would evaluate next

For a campus pilot, measure how many participants complete a first log, return after seven days and successfully recover their own backup. Ask which entries feel repetitive and whether people understand which data leaves their device. Use opt-in feedback and synthetic records for technical testing.

Before accepting sensitive real-world data, the project needs an independent security review, shared abuse controls, explicit retention and consent policies, and tests of hosted recovery and deletion. The current prototype makes no claim of certification, end-to-end encryption or clinical validation.
