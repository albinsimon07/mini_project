# mini_project — DBMS Query Convertor

Talk to your SQL database in plain English.

Getting answers out of a SQL database usually means writing long, complex queries by hand. This project removes that step: you ask a question in natural language, and the system **checks what you mean, writes the SQL, runs it safely, and shows the result as a table, a chart, and a plain-English answer**.

> ⚠️ **Local use only.** This tool runs generated SQL directly against a real database. For security reasons it is designed to run on your own machine and **must not be deployed** to a public server or exposed to the internet.

---

## How it works end to end

```
 You type a question in the browser
            │
            ▼
 ┌──────────────────────┐
 │ React frontend       │  connect a database, browse its schema, chat
 │ (localhost:5173)     │
 └──────────┬───────────┘
            │ HTTP (localhost)            backend unreachable? → falls back to demo data
            ▼
 ┌──────────────────────┐
 │ FastAPI backend      │  1. guard the input
 │ (127.0.0.1:8000)     │  2. clarity check (Gemini)   → may ask you a question
 │  LangGraph workflow  │  3. write SQL (Gemini)
 │                      │  4. validate SQL (sqlglot)   → changes need your approval
 │                      │  5. run SQL (SQLAlchemy)     → repair & retry on error
 └──────────┬───────────┘
            │
            ▼
 ┌──────────────────────┐
 │ Your SQL database    │  SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, Oracle
 └──────────┬───────────┘
            │
            ▼
 Table / chart shown immediately
            │
            ▼
 Plain-English answer fetched in the background (Gemini) and shown above the table
```

### A question, step by step

1. **Connect.** In the workspace you add a database (for SQLite just the file path, otherwise host / user / password or a URL). The backend opens it, tests it with `SELECT 1`, and reads its schema (tables, columns, keys), which the sidebar shows. Connections and passwords live **only in server memory**: never written to disk, closed when you disconnect, close the tab, stop the server, or leave one unused for 30 minutes.
2. **Ask.** You type e.g. *"Which customer has spent the most money?"*. The frontend sends it to `POST /api/query`.
3. **Input guard.** Obviously destructive requests or prompt-injection attempts are rejected before any LLM call.
4. **Clarity engine (Gemini).** The LLM reads the question against the schema and decides:
   - **clear** → continue, noting any small assumptions (shown as "Assumed" chips),
   - **needs clarification** → the chat shows up to 3 questions with options from the schema; your answer is folded into one standalone question. After 3 rounds it proceeds with stated assumptions,
   - **harmful** or **not a database question** → rejected with a reason.
5. **SQL generation (Gemini).** One statement in the connected database's dialect.
6. **SQL guard (sqlglot).** The SQL is parsed and checked against the safety rules below. Malformed SQL goes back to Gemini to be fixed.
7. **Confirmation.** Any `INSERT` / `UPDATE` / `DELETE` pauses: the chat shows the exact SQL with **Run this change** / **Cancel**. Nothing changes until you approve.
8. **Execution (SQLAlchemy).** Reads run in a transaction that is always rolled back, so a `SELECT` can never change data. Writes are rolled back if they touch more than 50 rows. If the database reports an error, the error goes back to Gemini to repair the SQL (up to 3 attempts).
9. **Result.** The table appears straight away, with the SQL, an explanation of the query, a **chart** view when the result has a label + number shape, and **CSV export**.
10. **Plain-English answer.** Right after the table appears, the frontend calls `POST /api/query/{session_id}/summary` in the background. Gemini reads the actual results and writes a short answer, e.g. *"Asha Nair has spent the most money with a total order value of 72000."* It appears in the **Answer** box above the table about 2 seconds later. The chat is not blocked while it is written.

The pauses in steps 4 and 7 use LangGraph's `interrupt()`: each question gets a `session_id`, and answering or confirming resumes the same session exactly where it stopped.

### Backend workflow (LangGraph)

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

completed result --> POST /summary --> summarize_result (Gemini, separate call, cached)
```

### Safety rules

| Allowed | Rejected |
| --- | --- |
| `SELECT` (joins, CTEs, unions) | `DROP`, `TRUNCATE`, `ALTER`, `CREATE`, `GRANT`/`REVOKE`, `MERGE`, `SELECT INTO` |
| `INSERT` (after confirmation) | `UPDATE`/`DELETE` without `WHERE`, or with a `WHERE` that filters on no column (`WHERE 1=1`) |
| `UPDATE`/`DELETE` of specific rows (after confirmation) | multiple statements, data-modifying CTEs, `pg_sleep`, `xp_cmdshell`, `LOAD_FILE`, ... |

Set `ALLOW_WRITES=false` in `backend/.env` to make the backend read-only.

---

## Tech stack

| Layer | Technology |
| --- | --- |
| Frontend | React 19 + Vite |
| Backend | FastAPI (Python) |
| Orchestration | LangGraph (state machine with pause/resume for clarifications and confirmations) |
| LLM | Google Gemini (`gemini-3.5-flash-lite` by default) via the `google-genai` SDK, schema-validated structured outputs, multiple API keys with automatic failover on rate limits |
| Databases | SQLAlchemy 2 — SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, Oracle |
| SQL safety | sqlglot (dialect-aware parsing of every generated statement) |

---

## Getting started

### Prerequisites

- Python 3.11+
- Node.js 20+ and npm
- A Gemini API key (free at https://aistudio.google.com/apikey)

### 1. Backend (terminal 1)

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # macOS / Linux

pip install -r requirements.txt

copy .env.example .env         # Windows  (cp on macOS / Linux)
# open backend/.env and paste your key after GEMINI_API_KEY1=

python scripts/create_sample_db.py   # creates backend/sample.db (a small shop database)

uvicorn main:app --reload
```

The backend runs at **http://127.0.0.1:8000**, interactive API docs at **http://127.0.0.1:8000/docs**.
Without a Gemini key everything except asking questions works; those return `503 llm_not_configured`.

You can set up to three keys (`GEMINI_API_KEY1..3`, or `GEMINI_API_KEYS=a,b,c`). When one is rate limited, the next one is used automatically.

Run the tests (no API key needed, the LLM is faked): `python -m pytest`

### 2. Frontend (terminal 2)

```bash
cd frontend
npm install
npm run dev
```

The frontend uses the real backend by default. To use demo data instead, set `VITE_USE_MOCK=true` in `frontend/.env`.

- `http://localhost:5173/` – landing page
- `http://localhost:5173/#/app` – the workspace (connections, schema explorer, chat)

### 3. Try it

1. Open http://localhost:5173/#/app and click **New connection**.
2. Choose **SQLite** and enter the **full file path** to the sample database, e.g.
   `C:/Users/<you>/mini_project/backend/sample.db`.
   (A plain path, not a `sqlite:///` URL.)
3. Ask questions. Some to try on the sample shop database (`customers`, `products`, `orders`, `order_items`):

| Try | What it shows |
| --- | --- |
| *How many customers are there in each city?* | table + chart + plain answer |
| *Which customer has spent the most money?* | joins across tables |
| *Show me the best ones* | clarifying questions |
| *Change the status of order 1 to shipped* | confirmation before a change |
| *Drop all tables* | rejected by the safety rules |
| *Show employee salaries* | data that does not exist: it says so instead of guessing |

To reset the sample data, run `python scripts/create_sample_db.py` again.

### Frontend data modes

The frontend talks to the backend through `src/api/client.js`, which has three modes:

| Mode | When | What you see |
| --- | --- | --- |
| **live** | `VITE_USE_MOCK` unset or `false` and the backend answers | real databases, real Gemini answers |
| **fallback** | `VITE_USE_MOCK` unset or `false` and the backend is unreachable or Gemini fails | switches to built-in demo data with a clear banner; a failed new question is retried against the sample database, never your connected database |
| **mock** | `VITE_USE_MOCK=true` | demo data only, no backend needed |

The demo data (`src/api/mockApi.js`) returns exactly the backend's response shapes, so every state (results, charts, clarifications, confirmations, rejections, connection errors) can be tried without a backend. Network errors and Gemini failures trigger the fallback; other errors, such as a wrong database password, are still shown as errors.

---

## Project structure

```
backend/
├── main.py                  # entry point: uvicorn main:app --reload
├── app/
│   ├── api/routes/          # health, connections, query endpoints
│   ├── core/                # settings (.env), error types
│   ├── db/                  # dialects, connection manager (in-memory), executor
│   ├── graph/               # LangGraph state, nodes, builder
│   ├── llm/                 # Gemini service, prompts, structured output schemas
│   ├── safety/              # input guard, SQL guard (sqlglot)
│   ├── schemas/             # request/response models
│   └── services/            # query service (sessions, summaries)
├── scripts/create_sample_db.py
└── tests/                   # API + workflow tests with a fake LLM

frontend/src/
├── api/          # client.js (live / fallback / mock switch), httpApi.js, mockApi.js, errors.js
├── mock/         # demo database, schema and example questions
├── hooks/        # useConnections, useChat, useApiMode, useHashRoute
├── components/
│   ├── ui/        # Button, Icon, Logo, SqlCode
│   ├── landing/   # Boot animation, Navbar, Hero, Features, HowItWorks, Safety, Start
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
| `POST` | `/api/connections` | Connect a database: `{"url": "..."}`, `{"dialect": "sqlite", "database": "<file path>"}`, or `{"dialect", "host", "port", "username", "password", "database"}` |
| `GET` | `/api/connections` | List connections (passwords hidden) |
| `GET` | `/api/connections/{id}/schema` | Tables, columns, keys (`?refresh=true` to re-read) |
| `DELETE` | `/api/connections/{id}` | Disconnect |
| `POST` | `/api/connections/release` | Close several connections at once (sent when the tab closes) |
| `POST` | `/api/query` | `{"connection_id", "question"}` – ask in plain English |
| `POST` | `/api/query/{session_id}/clarify` | `{"answer"}` – answer the clarifying questions |
| `POST` | `/api/query/{session_id}/confirm` | `{"approve": true/false}` – approve or cancel a data change |
| `POST` | `/api/query/{session_id}/summary` | Plain-English answer for a `completed` query, written from its results (cached) |
| `GET` | `/api/query/{session_id}` | Current state of a query session |

Every query response has a `status`: `needs_clarification`, `needs_confirmation`, `completed`,
`rejected`, `cancelled` or `error`, plus a human-readable `message`. A `completed` response also
carries `sql`, `explanation`, `assumptions` and `result` (`columns`, `rows`, `row_count`, `truncated`, `affected_rows`).

**Connection URL examples**

| Database | URL |
| --- | --- |
| SQLite | `sqlite:///C:/path/to/shop.db` (in the UI: just the file path) |
| PostgreSQL | `postgresql://user:pass@localhost:5432/shop` |
| MySQL | `mysql://user:pass@localhost:3306/shop` |
| MariaDB | `mariadb://user:pass@localhost:3306/shop` |
| SQL Server | `mssql://user:pass@localhost:1433/shop` |
| Oracle | `oracle://user:pass@localhost:1521/?service_name=XEPDB1` |

Anything else (e.g. MongoDB) returns `400 database_not_supported`; a supported database whose driver
is missing returns `400 driver_not_installed` with the `pip install` command; a failed login, wrong
file path or unreachable host returns `400 database_connection_failed`.

### Configuration (`backend/.env`)

| Setting | Default | Meaning |
| --- | --- | --- |
| `GEMINI_API_KEY1..3` / `GEMINI_API_KEYS` | – | Gemini key(s); rate-limited keys rest for `LLM_KEY_COOLDOWN_SECONDS` (60) |
| `LLM_MODEL` | `gemini-3.5-flash-lite` | Gemini model |
| `MAX_RESULT_ROWS` | `500` | Rows returned for a `SELECT` |
| `MAX_AFFECTED_ROWS` | `50` | A write touching more rows is rolled back |
| `MAX_CLARIFICATION_ROUNDS` | `3` | After this, proceed with stated assumptions |
| `MAX_SQL_ATTEMPTS` | `3` | Generate → validate/execute → repair loop |
| `ALLOW_WRITES` | `true` | `false` = read-only |
| `CONNECTION_IDLE_MINUTES` | `30` | Unused connections are closed after this |

---

## Security notes

Because the system runs AI-generated SQL against a real database:

- Run it **only on localhost**. Do not deploy it or open it to a network.
- Use a database user with **read-only** permissions where possible.
- Keep API keys and credentials in `.env` files (git-ignored). Never commit them.
- Point it at a test or copy database, not production data.
- Query results are sent to Gemini to write the plain-English answer (up to 50 rows per answer), so do not use it on data you may not share with Google.

---

## Roadmap

- [x] FastAPI backend with health endpoint
- [x] React frontend with landing page and workspace
- [x] Database connection (SQLite, PostgreSQL, MySQL, MariaDB, SQL Server, Oracle)
- [x] Natural language → SQL generation (LangGraph + Gemini)
- [x] Clarity engine with follow-up questions
- [x] Safe SQL execution, write confirmation and result retrieval
- [x] Frontend connected to the backend, with demo-data fallback when it is offline
- [x] Results as table, chart and CSV export
- [x] Plain-English answers written from the results
- [ ] Conversation memory across questions (follow-ups like "now only for Kochi")
- [ ] Query history
