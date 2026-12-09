# CampusFlow — Smart Campus Event & Resource Optimization

CampusFlow is a full-stack academic prototype that applies Discrete Mathematics to campus event planning. It includes role-based access, server-side authentication, persistent data, and interactive mathematical tools.

## Technology

- Frontend: HTML, CSS, vanilla JavaScript, Chart.js
- Backend: Node.js built-in HTTP server and APIs
- Persistence: JSON data store (`data/campusflow.json`)
- Authentication: password hashing with Node.js `scrypt`, server-side sessions, HttpOnly cookies
- Authorization: server-enforced role-based access control (RBAC)

No third-party npm packages are required. Use Node.js 18 or later.

## Run locally

1. Extract the ZIP and open the `CampusFlow` folder in VS Code.
2. Open a terminal in that folder.
3. Run:

   ```powershell
   npm start
   ```

4. Open `http://localhost:3000` in Chrome or Edge.

The server creates the `data/` folder and database file automatically on first start. Do not open `index.html` directly; use the local server URL.

## Demo accounts

| Role | Email | Password |
|---|---|---|
| Admin | `admin@campusflow.local` | `Admin@12345` |
| Organizer | `organizer@campusflow.local` | `Organize@12345` |
| Student | `student@campusflow.local` | `Student@12345` |

These are demonstration credentials for local evaluation. Before deployment, set `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ORGANIZER_EMAIL`, `ORGANIZER_PASSWORD`, `STUDENT_EMAIL`, and `STUDENT_PASSWORD` as environment variables before the first server start, and use a fresh data store. Production mode refuses to start if these are missing/weak or if local demo accounts are still present. Public sign-up creates **Student** accounts only; users cannot choose or self-assign Admin or Organizer roles.

## Access permissions

| Feature | Admin | Organizer | Student |
|---|---:|---:|---:|
| View dashboard and mathematical tools | Yes | Yes | Yes |
| View student directory | Yes | Yes (read-only) | Own profile only / directory hidden |
| Add or remove student records | Yes | No | No |
| Create or delete events | Yes | Yes | No |
| Register a participant to an event | Yes | Yes | No |
| Register own account for an event | Yes | Yes | Yes |
| View event schedule and reports | Yes | Yes | Yes |

Permissions are checked by the backend API, not only by hiding interface controls.

## Upload to GitHub

Create an empty repository on GitHub, then run these commands from the `CampusFlow` project folder:

```powershell
git init
git add .
git commit -m "Build CampusFlow full-stack role-based platform"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/CampusFlow.git
git push -u origin main
```

Replace the remote URL with your own repository URL. The runtime `data/` folder and credentials are excluded by `.gitignore`.

## API overview

- `POST /api/auth/login` — sign in
- `POST /api/auth/register` — create a student account
- `POST /api/auth/logout` — sign out
- `GET /api/auth/me` — current authenticated user
- `GET /api/data` — role-filtered workspace data
- `POST /api/students` and `DELETE /api/students/:id` — admin student management
- `POST /api/events` and `DELETE /api/events/:id` — admin/organizer event management
- `POST /api/events/:id/register` — event registration
- `GET /api/health` — service health check

## Mathematical modules

- Combinations (`nCr`) — team selection count
- Inclusion–Exclusion — unique participants across two events
- Generalized Pigeonhole Principle — minimum guaranteed load
- Graph Theory — event conflict graph and adjacency matrix
- Greedy Graph Coloring — conflict-aware slot assignment
- Bipartite Matching — event-to-room capacity matching
- Number Theory — GCD, LCM and Chinese Remainder Theorem
- Propositional Logic — rule validation
- CSV event report export

## Data and deployment notes

- Persistent application data is stored in `data/campusflow.json`; this file is generated at runtime and is excluded from Git.
- The session store is in memory. Restarting the server signs users out; their accounts and project data remain stored.
- This is an educational prototype, not a production campus identity system. Before public/real-world deployment, use HTTPS, a managed database, a persistent session store, stronger operational monitoring, backups, account recovery, and changed secrets/credentials. Configure `NODE_ENV=production` behind an HTTPS reverse proxy so session cookies use the `Secure` flag. Set the demo account environment variables before the first launch; do not publish the default demo passwords.
- The scheduler uses greedy graph coloring and does not guarantee a minimum number of slots. Room matching is a simplified one-to-one capacity match, not a complete room booking engine.

## Project team

Group 10 — Saksham Gupta, Mandeep Singh, Poorva Sawant, Purva Thorat.
