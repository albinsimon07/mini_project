# mini_project — DBMS Query Convertor

Talk to your SQL database in plain English.

Getting answers out of a SQL database usually means writing long, complex queries by hand. This project removes that step: the user asks a question in natural language, and the system **generates the SQL, executes it against the database, and returns the results**.

> ⚠️ **Local use only.** This tool runs generated SQL directly against a real database. For security reasons it is designed to run on your own machine and **must not be deployed** to a public server or exposed to the internet.

---

## How it works

```
 User question (natural language)
            │
            ▼
   ┌─────────────────┐
   │ React frontend  │  — chat-style input, results table
   └────────┬────────┘
            │ HTTP (localhost)
            ▼
   ┌─────────────────┐
   │ FastAPI backend │  1. understand the question
   │                 │  2. generate SQL
   │                 │  3. execute SQL
   └────────┬────────┘
            │
            ▼
   ┌─────────────────┐
   │  SQL database   │
   └─────────────────┘
            │
            ▼
   Results returned to the user
```

**Example**

| You ask | System generates |
| --- | --- |
| "Show me the top 5 customers by total orders" | `SELECT customer_name, COUNT(*) AS total_orders FROM orders GROUP BY customer_name ORDER BY total_orders DESC LIMIT 5;` |

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React + Vite |
| Backend | FastAPI (Python) |
| Orchestration | LangGraph (state machine with pause/resume for clarifications and confirmations) |
| LLM | Claude (`claude-opus-5-5`) via the official Anthropic SDK, structured outputs |
| Databases | SQLAlchemy 2 — SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, Oracle |
| SQL safety | sqlglot (dialect-aware parsing of every generated statement) |

---

## Backend workflow (LangGraph)

```
question -> guard_input -> assess_clarity --unclear--> ask_user (pause) --answer--+
                                 |                                                |
                                 +<-----------------------------------------------+
                               clear
                                 v
            generate_sql -> validate_sql --write--> confirm_write (pause) --> execute_sql
                 ^                |                                              |
                 |              read ------------------------------------------->|
                 +---- repair on parse/database error (max 3 attempts) ----------+
```

1. **Input guard** – rejects clearly destructive or prompt-injection requests before any LLM call.
2. **Clarity engine** – the LLM checks the request against the schema. If it can be read in
   materially different ways, the API returns `needs_clarification` with up to 3 specific questions.
   Answers are folded into a standalone `resolved_question`. After 3 rounds it proceeds with stated assumptions.
3. **SQL generation** – one statement in the connected database's dialect.
4. **SQL guard** – parses the SQL and enforces the rules below. Malformed SQL is sent back for repair.
5. **Confirmation** – any INSERT/UPDATE/DELETE pauses with `needs_confirmation` and runs only after approval.
6. **Execution** – reads run in a transaction that is always rolled back; writes are rolled back if they
   touch more than `MAX_AFFECTED_ROWS` rows (default 50).

### Safety rules

| Allowed | Rejected |
| --- | --- |
| `SELECT` (joins, CTEs, unions) | `DROP`, `TRUNCATE`, `ALTER`, `CREATE`, `GRANT`/`REVOKE`, `MERGE`, `SELECT INTO` |
| `INSERT` (after confirmation) | `UPDATE`/`DELETE` without `WHERE`, or with a `WHERE` that filters on no column (`WHERE 1=1`) |
| `UPDATE`/`DELETE` of specific rows (after confirmation) | multiple statements, data-modifying CTEs, `pg_sleep`, `xp_cmdshell`, `LOAD_FILE`, ... |

Set `ALLOW_WRITES=false` to make the backend read-only.

---

## Getting started

### Prerequisites

- Python 3.11+
- Node.js 18+ and npm
- A SQL database running locally

### 1. Backend (FastAPI)

```bash
cd backend

# create and activate a virtual environment
python -m venv venv
venv\Scriptsctivate        # Windows
# source venv/bin/activate   # macOS / Linux

pip install -r requirements.txt

# configure the LLM key
copy .env.example .env       # Windows  (cp on macOS / Linux)
# then set ANTHROPIC_API_KEY in .env  (or run `ant auth login`)

# optional: create a sample SQLite database (backend/sample.db)
python scripts/create_sample_db.py

uvicorn main:app --reload
```

The backend runs at **http://127.0.0.1:8000**, interactive docs at **http://127.0.0.1:8000/docs**.
Without an API key everything except `/api/query` works; that endpoint returns `503 llm_not_configured`.

Run the tests (no API key needed, the LLM is faked): `python -m pytest`

### 2. Frontend (React)

```bash
cd frontend
npm install
npm run dev
```

The frontend runs at the URL Vite prints (by default **http://localhost:5173**).

- `http://localhost:5173/` – landing page
- `http://localhost:5173/#/app` – the workspace (connections, schema explorer, chat)

**Mock mode (default).** The UI runs on built-in demo data (`src/api/mockApi.js`) and does not need the
backend. The mock returns exactly the backend's response shapes, so every state can be tried:
answers with tables/charts, clarifying questions, write confirmations, rejections, and connection
errors (use the demo URLs in the *New connection* dialog).

**Use the real backend.** Create `frontend/.env`:

```bash
VITE_USE_MOCK=false
VITE_API_URL=http://127.0.0.1:8000
```

and restart `npm run dev`. No component code changes are needed.

**Frontend structure**

```
frontend/src/
├── api/          # client.js (mock/real switch), httpApi.js, mockApi.js, errors.js
├── mock/         # demo database, schema and example questions
├── hooks/        # useConnections, useChat, useHashRoute
├── components/
│   ├── ui/        # Button, Icon, Logo, Reveal, SqlCode
│   ├── landing/   # Navbar, Hero, HeroDemo, sections
│   └── workspace/ # Sidebar, ChatPanel, AssistantMessage, ResultView, SqlBlock, ConnectDialog
├── pages/        # LandingPage, WorkspacePage
├── styles/       # tokens, base, ui, landing, workspace
└── lib/          # SQL highlighting, CSV export, formatting
```

---

## API

| Method | Endpoint | Description |
| --- | --- | --- |
| `GET` | `/health` | Backend is running |
| `GET` | `/api/databases/supported` | Supported database types and whether each driver is installed |
| `POST` | `/api/connections` | Connect a database: `{"url": "..."}` or `{"dialect", "host", "port", "username", "password", "database"}` |
| `GET` | `/api/connections` | List connections (passwords hidden) |
| `GET` | `/api/connections/{id}/schema` | Tables, columns, keys (`?refresh=true` to re-read) |
| `DELETE` | `/api/connections/{id}` | Disconnect |
| `POST` | `/api/query` | `{"connection_id", "question"}` – ask in plain English |
| `POST` | `/api/query/{session_id}/clarify` | `{"answer"}` – answer the clarifying questions |
| `POST` | `/api/query/{session_id}/confirm` | `{"approve": true/false}` – approve or cancel a data change |
| `GET` | `/api/query/{session_id}` | Current state of a query session |

Every query response has a `status`: `needs_clarification`, `needs_confirmation`, `completed`,
`rejected`, `cancelled` or `error`, plus a human-readable `message`.

**Connection URL examples**

| Database | URL |
| --- | --- |
| SQLite | `sqlite:///C:/path/to/shop.db` |
| PostgreSQL | `postgresql://user:pass@localhost:5432/shop` |
| MySQL | `mysql://user:pass@localhost:3306/shop` |
| MariaDB | `mariadb://user:pass@localhost:3306/shop` |
| SQL Server | `mssql://user:pass@localhost:1433/shop` |
| Oracle | `oracle://user:pass@localhost:1521/?service_name=XEPDB1` |

Anything else (e.g. MongoDB) returns `400 database_not_supported`; a supported database whose driver
is missing returns `400 driver_not_installed` with the `pip install` command; a failed login or
unreachable host returns `400 database_connection_failed`.

---

## Security notes

Because the system runs AI-generated SQL against a real database:

- Run it **only on localhost**. Do not deploy it or open it to a network.
- Use a database user with **read-only** permissions where possible.
- Keep credentials in a `.env` file (already git-ignored). Never commit them.
- Point it at a test or copy database, not production data.

---

## Roadmap

- [x] FastAPI backend with health endpoint
- [x] React frontend scaffold
- [x] Database connection (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, Oracle)
- [x] Natural language → SQL generation (LangGraph + Claude)
- [x] Clarity engine with follow-up questions
- [x] Safe SQL execution and result retrieval
- [x] Frontend UI for asking questions and viewing results (running on mock data)
- [ ] Connect the frontend to the backend (`VITE_USE_MOCK=false`)
we have chnaged the ui this is update