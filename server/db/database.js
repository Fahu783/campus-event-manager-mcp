import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';

const ALLOWED_CATEGORIES = new Set(['Tech', 'Cultural', 'Sports', 'Workshop', 'Seminar']);

export function createDatabase(customDbPath) {
  const resolvedPath = path.resolve(customDbPath || process.env.DB_PATH || './server/db/campus_events.db');
  fs.mkdirSync(path.dirname(resolvedPath), { recursive: true });

  const db = new Database(resolvedPath);
  db.pragma('foreign_keys = ON');

  const schemaPath = path.resolve('./server/db/schema.sql');
  if (fs.existsSync(schemaPath)) {
    db.exec(fs.readFileSync(schemaPath, 'utf-8'));
  }

  return db;
}

export function searchEvents(db, { query, category, onlyAvailable = false, limit = 20 }) {
  const conditions = [];
  const params = [];

  if (query && query.length > 0) {
    conditions.push('(LOWER(title) LIKE LOWER(?) OR LOWER(description) LIKE LOWER(?) OR LOWER(venue) LIKE LOWER(?))');
    const likeTerm = `%${query}%`;
    params.push(likeTerm, likeTerm, likeTerm);
  }

  if (category) {
    if (!ALLOWED_CATEGORIES.has(category)) {
      throw new Error(`Invalid event category: ${category}`);
    }
    conditions.push('category = ?');
    params.push(category);
  }

  if (onlyAvailable) {
    conditions.push('booked_count < capacity');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
  const sql = `
    SELECT
      id,
      title,
      category,
      venue,
      event_date,
      capacity,
      booked_count,
      (capacity - booked_count) AS seats_remaining,
      description
    FROM events
    ${whereClause}
    ORDER BY event_date ASC, id ASC
    LIMIT ?
  `;
  params.push(limit);

  return db.prepare(sql).all(...params);
}

export function registerForEvent(db, { eventId, studentRollNo, studentName, studentEmail }) {
  const tx = db.transaction(() => {
    const event = db.prepare(`
      SELECT id, title, venue, event_date, capacity, booked_count
      FROM events
      WHERE id = ?
    `).get(eventId);

    if (!event) {
      throw new Error(`Event with ID ${eventId} does not exist.`);
    }

    const existingReg = db.prepare(`
      SELECT id, status FROM registrations
      WHERE event_id = ? AND LOWER(student_roll_no) = LOWER(?)
    `).get(eventId, studentRollNo);

    if (existingReg && existingReg.status === 'CONFIRMED') {
      throw new Error(`Student ${studentRollNo} is already registered for "${event.title}".`);
    }

    if (event.booked_count >= event.capacity) {
      throw new Error(`Event "${event.title}" is full (${event.booked_count}/${event.capacity} seats booked).`);
    }

    let registrationId;
    if (existingReg && existingReg.status === 'CANCELLED') {
      db.prepare(`
        UPDATE registrations
        SET student_name = ?, student_email = ?, status = 'CONFIRMED', registered_at = datetime('now')
        WHERE id = ?
      `).run(studentName, studentEmail, existingReg.id);
      registrationId = existingReg.id;
    } else {
      const info = db.prepare(`
        INSERT INTO registrations (event_id, student_roll_no, student_name, student_email, status)
        VALUES (?, ?, ?, ?, 'CONFIRMED')
      `).run(eventId, studentRollNo, studentName, studentEmail);
      registrationId = Number(info.lastInsertRowid);
    }

    db.prepare(`
      UPDATE events
      SET booked_count = booked_count + 1
      WHERE id = ?
    `).run(eventId);

    const updatedEvent = db.prepare(`
      SELECT id, title, venue, event_date, capacity, booked_count, (capacity - booked_count) AS seats_remaining
      FROM events
      WHERE id = ?
    `).get(eventId);

    return {
      registrationId,
      status: 'CONFIRMED',
      studentRollNo,
      studentName,
      studentEmail,
      event: updatedEvent
    };
  });

  return tx();
}

export function getEventSummary(db, { category } = {}) {
  if (category && !ALLOWED_CATEGORIES.has(category)) {
    throw new Error(`Invalid event category: ${category}`);
  }

  const filterSql = category ? 'WHERE category = ?' : '';
  const params = category ? [category] : [];

  const totals = db.prepare(`
    SELECT
      COUNT(*) AS total_events,
      COALESCE(SUM(capacity), 0) AS total_capacity,
      COALESCE(SUM(booked_count), 0) AS total_booked,
      COALESCE(SUM(capacity - booked_count), 0) AS total_remaining
    FROM events
    ${filterSql}
  `).get(...params);

  const byCategory = db.prepare(`
    SELECT
      category,
      COUNT(*) AS event_count,
      SUM(capacity) AS capacity,
      SUM(booked_count) AS booked,
      SUM(capacity - booked_count) AS remaining,
      ROUND(CASE WHEN SUM(capacity) > 0 THEN (CAST(SUM(booked_count) AS REAL) / SUM(capacity)) * 100 ELSE 0 END, 1) AS occupancy_pct
    FROM events
    ${filterSql}
    GROUP BY category
    ORDER BY category ASC
  `).all(...params);

  const events = db.prepare(`
    SELECT
      id,
      title,
      category,
      venue,
      event_date,
      capacity,
      booked_count,
      (capacity - booked_count) AS seats_remaining,
      ROUND(CASE WHEN capacity > 0 THEN (CAST(booked_count AS REAL) / capacity) * 100 ELSE 0 END, 1) AS occupancy_pct
    FROM events
    ${filterSql}
    ORDER BY event_date ASC, id ASC
  `).all(...params);

  return {
    generatedAt: new Date().toISOString(),
    filterCategory: category || 'ALL',
    totals,
    byCategory,
    events
  };
}
