# ActionHub — Project Management for Manufacturing Teams

> "Hazaar kaam mein se paanch kaam nikalna. Paanch kaam agar kar diya toh hazaar kaam automatic ho jayega."
> 
> *Find the 5 that matter from 1000 — everything else resolves.*

ActionHub is a project management platform built for people who run factories, not startups. Plant managers tracking 1,500 open action items across Excel sheets, WhatsApp groups, and paper printouts. Teams that think in Hindi and work from factory floors, not Slack channels.

**Live Demo:** [actionhub-pm.netlify.app](https://actionhub-pm.netlify.app)

---

## The Problem

A plant manager at one of India's largest auto component manufacturers (₹10,000+ crore, publicly listed) tracks:
- **1,500 open action items** across separate Excel sheets — one per project, one for corporate, one for internal, one for MMC
- Morning routine: chase team for updates they haven't made. Every. Single. Day.
- Real work happens on **WhatsApp** — contractor sends a photo of electrical panels, that becomes an action item
- Tracks everything from 440V cable routing to toilet proximity regulations (government compliance)
- No tool helps him find the **5 items from 1000** that actually matter

Jira, Asana, Monday.com — $15B+ in combined valuation — and not one of them works for this person.

## What ActionHub Does

### 8 Views, One Platform

| View | Purpose |
|------|---------|
| **Dashboard** | KPIs, overdue items, priority breakdown, team workload at a glance |
| **Open Points** | Filter/search/sort across all action items with bulk operations |
| **Item Detail** | Full history, remarks timeline, file attachments, status tracking |
| **Create Item** | Quick capture with project, assignee, priority, due date |
| **Meetings** | MOM (Minutes of Meeting) management with linked action items |
| **Projects** | Multi-project tracking (Plant Setup, Corporate Ops, Engineering) |
| **Teams** | Team workload, member assignments, capacity overview |
| **Analytics** | Charts for completion trends, priority distribution, team performance |

### Key Features

- 🏭 **Built for manufacturing** — vocabulary matches the domain (open points, MOM, plant operations)
- 📱 **Mobile-first** — works on the factory floor, not just at a desk
- 👥 **Multi-team** — Management, Engineering, Process Engineering, Plant Operations
- 📊 **Analytics** — Chart.js powered dashboards with real metrics
- 🔐 **Role-based access** — Admin, Manager, Team Lead, Member roles
- ⚡ **Fast** — single HTML frontend, no build step, loads instantly

## Tech Stack

### Frontend
- **Single HTML file** (1,344 lines) — no build tools, no framework, no bundler
- Tailwind CSS (CDN) + Chart.js for analytics
- Vanilla JavaScript with localStorage (standalone mode)
- Mobile-first responsive design

### Backend
- **Node.js + Express** — 9 route files, 37 API endpoints
- **SQLite** (sql.js for pure-JS compatibility) — 9 database tables
- **JWT authentication** with bcrypt password hashing
- Helmet, CORS, rate limiting, compression
- ~7,700 lines of server code

### Database Schema (9 Tables)

```
users          — team members with roles and departments
teams          — organizational units
projects       — multi-project tracking
meetings       — minutes of meeting records
action_items   — the core: open points with full lifecycle
action_remarks — threaded comments/updates on items
documents      — file/document tracking
document_reviews — review workflow
notifications  — in-app notification system
```

## Quick Start

### Frontend Only (Demo Mode)
```bash
# Just open the HTML file — it works standalone with localStorage
open frontend/index.html
```

### Full Stack
```bash
# Install backend dependencies
cd backend
npm install

# Seed the database with sample data
npm run seed
# → 3 projects, 4 teams, 10 users, 32 action items, 5 meetings

# Start the server
npm start
# → Running on http://localhost:3000

# Test credentials
# Email: rajesh.kumar@company.com
# Password: password123
```

### API Endpoints

```
POST   /api/auth/login              — JWT login
POST   /api/auth/register           — create account
GET    /api/dashboard/stats         — KPI overview
GET    /api/action-items            — list with filters
POST   /api/action-items            — create new item
GET    /api/action-items/:id        — item detail + remarks
PUT    /api/action-items/:id        — update item
POST   /api/action-items/:id/remarks — add remark/update
GET    /api/projects                — all projects
GET    /api/meetings                — all meetings
GET    /api/teams                   — team list + members
GET    /api/users                   — user directory
...and 24 more endpoints
```

## Seed Data

The seed script populates realistic manufacturing data:

- **Minda Plant Setup** — new manufacturing facility construction
- **Corporate Operations** — HQ coordination and compliance
- **Internal Engineering** — R&D and process improvement
- 4 teams: Management (8), Engineering (12), Process Engineering (7), Plant Operations (10)
- 32 action items across all projects with varied priorities and statuses
- 12 remarks showing real update patterns
- 5 meetings with linked action items

## Project Structure

```
actionhub/
├── README.md
├── frontend/
│   └── index.html          # Complete frontend (1,344 lines)
├── backend/
│   ├── package.json
│   ├── src/
│   │   ├── server.js       # Express app entry point
│   │   ├── models/
│   │   │   └── database.js # sql.js database layer
│   │   ├── routes/
│   │   │   ├── auth.js
│   │   │   ├── action-items.js
│   │   │   ├── projects.js
│   │   │   ├── meetings.js
│   │   │   ├── teams.js
│   │   │   ├── users.js
│   │   │   ├── dashboard.js
│   │   │   ├── documents.js
│   │   │   └── notifications.js
│   │   ├── middleware/
│   │   └── utils/
│   ├── tests/
│   └── data/               # SQLite database file
```

## Roadmap

- [ ] Wire frontend to backend API (currently standalone with localStorage)
- [ ] WhatsApp integration — message → action item automation
- [ ] Microsoft Teams integration — meeting notes → MOM + action items
- [ ] Email notifications and digests
- [ ] Android APK (mobile app wrapper)
- [ ] AI-powered "5 from 1000" — surface the items that actually matter
- [ ] Hindi language support
- [ ] Offline-first with sync (for factory floors with spotty WiFi)

## Built With

Built in one evening as part of the [AI-Native Book](https://github.com/venkatesh3007/agentic-ai-book) — 31 products in 31 days sprint. Day 9.

The fact that one person could build this in one night tells you how neglected this space is.

## License

ISC
