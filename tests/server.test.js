import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createDatabase, searchEvents, registerForEvent, getEventSummary } from '../server/db/database.js';
import { searchEventsSchema, registerEventSchema } from '../server/validation.js';

function makeTempDb() {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mcp-events-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const db = createDatabase(dbPath);
  db.exec(`
    INSERT INTO events (title, category, venue, event_date, capacity, booked_count, description)
    VALUES
      ('AI Summit', 'Tech', 'Hall 1', '2027-01-10 10:00', 2, 1, 'AI talks'),
      ('Full Seminar', 'Seminar', 'Hall 2', '2027-01-12 11:00', 1, 1, 'Capacity full');
  `);
  return { db, tmpDir };
}

test('searchEvents filters by category and availability', () => {
  const { db, tmpDir } = makeTempDb();
  try {
    const techEvents = searchEvents(db, { category: 'Tech', onlyAvailable: true, limit: 10 });
    assert.equal(techEvents.length, 1);
    assert.equal(techEvents[0].title, 'AI Summit');
    assert.equal(techEvents[0].seats_remaining, 1);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('registerForEvent books a seat, prevents duplicates, and blocks full events', () => {
  const { db, tmpDir } = makeTempDb();
  try {
    const reg = registerForEvent(db, {
      eventId: 1,
      studentRollNo: '1023158',
      studentName: 'Test Student',
      studentEmail: 'student@example.edu'
    });
    assert.equal(reg.status, 'CONFIRMED');
    assert.equal(reg.event.seats_remaining, 0);

    // Duplicate registration should fail
    assert.throws(() => {
      registerForEvent(db, {
        eventId: 1,
        studentRollNo: '1023158',
        studentName: 'Test Student',
        studentEmail: 'student@example.edu'
      });
    }, /already registered/i);

    // Full event should fail
    assert.throws(() => {
      registerForEvent(db, {
        eventId: 2,
        studentRollNo: '1023199',
        studentName: 'Another Student',
        studentEmail: 'another@example.edu'
      });
    }, /full/i);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('getEventSummary aggregates totals accurately', () => {
  const { db, tmpDir } = makeTempDb();
  try {
    const summary = getEventSummary(db, {});
    assert.equal(summary.totals.total_events, 2);
    assert.equal(summary.totals.total_capacity, 3);
    assert.equal(summary.totals.total_booked, 2);
    assert.equal(summary.totals.total_remaining, 1);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('zod schemas reject malformed payloads', () => {
  assert.equal(searchEventsSchema.safeParse({ limit: -5 }).success, false);
  assert.equal(registerEventSchema.safeParse({ eventId: 0, studentRollNo: '', studentName: 'A', studentEmail: 'bad' }).success, false);
});
