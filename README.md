# Campus Event & Seat Manager — MCP Capstone Project

A starter **Model Context Protocol (MCP)** server built with Node.js (`@modelcontextprotocol/sdk`), SQLite (`better-sqlite3`), `zod` input validation, and an interactive HTML/JS UI resource (`ui://campus-events/dashboard`) configured for **VS Code**.

## Project Structure

```text
mcp-capstone-project/
├── .vscode/
│   ├── mcp.json              # VS Code MCP server stdio configuration
│   └── settings.json         # Editor formatting defaults
├── server/
│   ├── index.js              # MCP server, tool registrations & ui:// resource handlers
│   ├── validation.js         # Zod schemas & error formatting
│   └── db/
│       ├── schema.sql        # SQLite tables, constraints & indexes
│       ├── database.js       # Parameterized queries & transactional seat booking
│       └── seed.js           # Sample campus events & registrations
├── ui/
│   └── dashboard.html        # Interactive UI resource for event & seat visualization
├── tests/
│   └── server.test.js        # Unit tests for DB logic, validation & edge cases
├── .env.example              # Environment variable template
├── .gitignore                # Ignores node_modules, .env, and SQLite DB files
├── package.json              # Dependencies and npm scripts
└── README.md                 # Setup and usage instructions
```

## Quick Start in VS Code

1. **Extract & Open in VS Code**:
   Unzip `mcp-capstone-project.zip` and open the `mcp-capstone-project` folder in VS Code.

2. **Install Dependencies**:
   ```bash
   npm install
   ```

3. **Configure Environment & Seed SQLite**:
   ```bash
   cp .env.example .env
   npm run seed
   ```

4. **Run Unit Tests**:
   ```bash
   npm test
   ```

5. **Connect in VS Code / MCP Inspector**:
   - VS Code automatically detects `.vscode/mcp.json` (ensure MCP support is enabled in VS Code / GitHub Copilot Chat agent mode).
   - To test tools directly in MCP Inspector:
     ```bash
     npx @modelcontextprotocol/inspector node server/index.js
     ```

## Registered MCP Capabilities

- **Tools**:
  - `search_events`: Filter events by `query`, `category`, `onlyAvailable`, and `limit`.
  - `register_for_event`: Atomically validate seat availability, prevent duplicate roll-number bookings, and update `booked_count` in SQLite.
  - `get_event_summary`: Return aggregated capacity metrics and link `ui://campus-events/dashboard`.
- **Resources**:
  - `ui://campus-events/dashboard` (`text/html`): Interactive event & seat capacity dashboard.
  - `data://campus-events/summary` (`application/json`): Live JSON capacity summary.
