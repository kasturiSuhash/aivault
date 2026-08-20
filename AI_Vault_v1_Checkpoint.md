# AI Vault v1.0 --- Project Checkpoint

## Status

AI Vault v1.0 is the current stable production checkpoint.

-   Production deployment: Vercel
-   Source control: GitHub
-   Database/authentication: Firebase
-   AI: Gemini API
-   Framework: Next.js 16.3.1
-   Mobile: Installable PWA
-   Cost philosophy: zero-cost/free-tier oriented

## Core Product Philosophy

AI Vault is a personal digital vault for saving and organizing useful
things discovered online.

The project should remain: - Simple to use - Fast for normal
operations - AI-assisted rather than AI-dependent - Personal and
user-specific - Free/low-cost wherever practical - Easy to extend
without rewriting the core application

## Current Features

### Vault

-   Add items
-   Edit items
-   Delete items
-   Favorite/unfavorite
-   Recently saved section
-   All Items section
-   Type-based filtering
-   Dynamic category filtering
-   Tags
-   Notes
-   URL normalization
-   Website metadata extraction

### Search

-   Local search
-   Relevance-based ranking
-   Title/category/tag/type prioritization
-   Fuzzy matching
-   Metadata/AI-field matching
-   Natural-language AI search
-   Local-search fallback when AI search fails
-   Search loading state
-   Mobile-friendly search
-   Recently Saved limited to latest 4 items

### AI

-   AI categorization
-   AI keywords
-   AI summary
-   Natural-language search interpretation
-   Gemini accessed through server-side API routes
-   API key kept in environment variables

### Authentication / Database

-   Google authentication
-   Firebase Authentication
-   Firestore persistence
-   User-specific vault data
-   Firestore security rules configured
-   Duplicate URL protection
-   Duplicate protection for URL-less items

### UI / Mobile

-   Responsive desktop/mobile interface
-   Independently scrolling mobile sidebar
-   Mobile background scroll locking when sidebar is open
-   Responsive item cards
-   Dynamic categories
-   PWA manifest
-   PWA icons
-   Installable Android PWA

## Current API Routes

``` text
/api/categorize
/api/metadata
/api/search
```

The browser communicates with these Next.js API routes. Gemini
credentials remain server-side.

## Environment Variables

Local secrets are stored in:

``` text
.env.local
```

The file is ignored by Git.

Current environment configuration includes Firebase public web
configuration and:

``` text
GEMINI_API_KEY
```

Never commit `.env.local` or expose the Gemini key in client-side code.

## Project Structure

High-level structure:

``` text
aivault/
├── public/
│   ├── icon-192.png
│   └── icon-512.png
├── src/
│   └── app/
│       ├── page.tsx
│       ├── manifest.ts
│       └── api/
│           ├── categorize/
│           │   └── route.ts
│           ├── metadata/
│           │   └── route.ts
│           └── search/
│               └── route.ts
├── .env.local
├── .gitignore
├── package.json
└── ...
```

Old experimental/backup source files should stay outside the application
source tree.

## Production Verification

The following have been verified:

-   `npm run build` succeeds
-   GitHub repository is synchronized
-   Vercel production deployment works
-   Google login works on production
-   Firestore operations work on production
-   AI categorization works
-   AI search works
-   Add/edit/delete work
-   Favorites work
-   Search works
-   Mobile sidebar works
-   PWA manifest works
-   PWA icons work
-   Android installation works

## Git Workflow

Work from:

``` text
D:\VSCODE\aivault
```

Typical workflow:

``` powershell
git status
git add .
git commit -m "Describe the change"
git push origin main
```

Vercel automatically redeploys after a successful push.

Before every push: 1. Run `npm run build` 2. Check `git status` 3.
Confirm `.env.local` is not staged 4. Commit 5. Push 6. Verify Vercel
deployment

## Known v1 Decisions

### Types vs Categories

Types are fixed:

``` text
Website
App
Game
Book
Tool
```

Categories are dynamic and come from the saved item's `category` field.

This distinction should be preserved.

### Search

Normal search should remain local and inexpensive.

Gemini should be used only when AI interpretation adds meaningful value.

### Workspaces

Real multi-workspace functionality has deliberately NOT been implemented
yet.

Do not introduce a complex workspace data model without planning it
first.

## Known Limitations / Deferred Items

These are intentionally deferred rather than bugs:

-   Browser extension
-   Bulk item operations
-   Advanced filtering/sorting
-   More sophisticated AI organization
-   Custom domain
-   Native Android APK/AAB
-   Advanced analytics
-   Multi-workspace architecture
-   Sophisticated offline synchronization

## Recommended v1.1 Priorities

### Priority 1 --- Browser extension

Save the current webpage directly into AI Vault from the browser.

Expected flow:

``` text
Browser
  ↓
Save to AI Vault
  ↓
URL + page information
  ↓
AI Vault API
  ↓
Firestore
```

### Priority 2 --- Better AI organization

Allow AI to suggest: - Category - Tags - Summary - Type

while keeping the user in control.

### Priority 3 --- Vault management

Consider: - Bulk selection - Bulk delete - Bulk favorite - Bulk category
changes - Advanced filters - Better sorting

## v1.1 Safety Rule

Do not modify the production architecture unnecessarily.

Before major changes: 1. Create a Git checkpoint. 2. Make one logical
change at a time. 3. Run the production build. 4. Test locally. 5. Push
only after verification. 6. Verify the Vercel deployment.

## Definition of v1.0

AI Vault v1.0 is considered complete when the current deployed version
remains stable and usable as a personal digital vault with Firebase
persistence, Gemini-assisted organization/search, responsive UI, and
installable PWA support.

Future work should build on this checkpoint rather than replacing the
core philosophy.
