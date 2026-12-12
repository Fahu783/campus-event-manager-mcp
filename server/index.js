import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createDatabase, searchEvents, registerForEvent, getEventSummary } from './db/database.js';
import { searchEventsSchema, registerEventSchema, eventSummarySchema, formatZodError } from './validation.js';

dotenv.config();

const DASHBOARD_URI = 'ui://campus-events/dashboard';
const SUMMARY_DATA_URI = 'data://campus-events/summary';

function loadDashboardHtml(summaryData) {
  const htmlPath = path.resolve('./ui/dashboard.html');
  const rawHtml = fs.readFileSync(htmlPath, 'utf-8');
  const injectedScript = `<script>window.__MCP_EVENT_DATA__ = ${JSON.stringify(summaryData).replace(/</g, '\\u003c')};</script>`;
  return rawHtml.replace('</head>', `${injectedScript}
</head>`);
}

export function buildMcpServer(customDbPath) {
  const db = createDatabase(customDbPath);

  const server = new McpServer({
    name: 'campus-event-manager-mcp',
    version: '1.0.0'
  });

  server.registerTool(
    'search_events',
    {
      title: 'Search Campus Events',
      description: 'Search upcoming campus events by keyword, category, or seat availability from SQLite.',
      inputSchema: {
        query: searchEventsSchema.shape.query,
        category: searchEventsSchema.shape.category,
        onlyAvailable: searchEventsSchema.shape.onlyAvailable,
        limit: searchEventsSchema.shape.limit
      }
    },
    async (args) => {
      try {
        const parsed = searchEventsSchema.safeParse(args ?? {});
        if (!parsed.success) {
          return {
            isError: true,
            content: [{ type: 'text', text: formatZodError(parsed.error) }]
          };
        }

        const events = searchEvents(db, parsed.data);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify({ count: events.length, events }, null, 2)
            }
          ]
        };
      } catch (err) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Failed to search events: ${err.message}` }]
        };
      }
    }
  );

  server.registerTool(
    'register_for_event',
    {
      title: 'Register Student for Event',
      description: 'Register a student for a campus event and atomically decrement available seats in SQLite.',
      inputSchema: {
        eventId: registerEventSchema.shape.eventId,
        studentRollNo: registerEventSchema.shape.studentRollNo,
        studentName: registerEventSchema.shape.studentName,
        studentEmail: registerEventSchema.shape.studentEmail
      }
    },
    async (args) => {
      try {
        const parsed = registerEventSchema.safeParse(args ?? {});
        if (!parsed.success) {
          return {
            isError: true,
            content: [{ type: 'text', text: formatZodError(parsed.error) }]
          };
        }

        const result = registerForEvent(db, parsed.data);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(result, null, 2)
            }
          ]
        };
      } catch (err) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Registration error: ${err.message}` }]
        };
      }
    }
  );

  server.registerTool(
    'get_event_summary',
    {
      title: 'Get Event Capacity Summary & UI Dashboard',
      description: 'Retrieve live capacity statistics and link the interactive ui://campus-events/dashboard resource.',
      inputSchema: {
        category: eventSummarySchema.shape.category
      }
    },
    async (args) => {
      try {
        const parsed = eventSummarySchema.safeParse(args ?? {});
        if (!parsed.success) {
          return {
            isError: true,
            content: [{ type: 'text', text: formatZodError(parsed.error) }]
          };
        }

        const summary = getEventSummary(db, parsed.data);
        return {
          content: [
            {
              type: 'text',
              text: JSON.stringify(summary, null, 2)
            },
            {
              type: 'resource_link',
              uri: DASHBOARD_URI,
              name: 'Campus Events Interactive Dashboard',
              mimeType: 'text/html',
              description: 'Interactive HTML/JS dashboard displaying live seat availability and event filters.'
            }
          ]
        };
      } catch (err) {
        return {
          isError: true,
          content: [{ type: 'text', text: `Summary error: ${err.message}` }]
        };
      }
    }
  );

  server.registerResource(
    'campus-events-dashboard',
    DASHBOARD_URI,
    {
      title: 'Campus Events Interactive Dashboard',
      description: 'Interactive UI resource rendering live event capacity and seat counts.',
      mimeType: 'text/html'
    },
    async (uri) => {
      const summary = getEventSummary(db, {});
      const html = loadDashboardHtml(summary);
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'text/html',
            text: html
          }
        ]
      };
    }
  );

  server.registerResource(
    'campus-events-summary-json',
    SUMMARY_DATA_URI,
    {
      title: 'Campus Events Summary JSON',
      description: 'Structured JSON snapshot of all campus events and seat occupancy.',
      mimeType: 'application/json'
    },
    async (uri) => {
      const summary = getEventSummary(db, {});
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: 'application/json',
            text: JSON.stringify(summary, null, 2)
          }
        ]
      };
    }
  );

  return { server, db };
}

async function main() {
  const { server, db } = buildMcpServer();
  const transport = new StdioServerTransport();

  const cleanup = () => {
    try { db.close(); } catch (_) {}
  };
  process.on('SIGINT', () => { cleanup(); process.exit(0); });
  process.on('SIGTERM', () => { cleanup(); process.exit(0); });

  await server.connect(transport);
  console.error('Campus Event Manager MCP server running on stdio');
}

const isDirectRun = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(import.meta.url.replace('file://', ''));
if (isDirectRun) {
  main().catch((err) => {
    console.error('Fatal MCP server error:', err);
    process.exit(1);
  });
}
