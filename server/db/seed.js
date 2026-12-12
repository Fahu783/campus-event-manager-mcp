import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import dotenv from 'dotenv';

dotenv.config();

const dbPath = path.resolve(process.env.DB_PATH || './server/db/campus_events.db');
fs.mkdirSync(path.dirname(dbPath), { recursive: true });

const schemaPath = path.resolve('./server/db/schema.sql');
const schema = fs.readFileSync(schemaPath, 'utf-8');

const db = new Database(dbPath);
db.exec(schema);

const existing = db.prepare('SELECT COUNT(*) AS count FROM events').get();
if (existing.count === 0) {
  const insertEvent = db.prepare(`
    INSERT INTO events (title, category, venue, event_date, capacity, booked_count, description)
    VALUES (@title, @category, @venue, @event_date, @capacity, @booked_count, @description)
  `);

  const sampleEvents = [
    {
      title: 'Agentic AI & MCP Hands-On Workshop',
      category: 'Workshop',
      venue: 'Auditorium Hall A',
      event_date: '2027-01-18 10:00',
      capacity: 120,
      booked_count: 84,
      description: 'Build tool-enabled AI workflows and interactive ui:// resources using Model Context Protocol.'
    },
    {
      title: 'Inter-College Hackathon 2027',
      category: 'Tech',
      venue: 'Innovation Lab 204',
      event_date: '2027-02-04 09:00',
      capacity: 150,
      booked_count: 142,
      description: '24-hour sprint solving campus sustainability, healthcare, and cloud scheduling challenges.'
    },
    {
      title: 'Annual Cultural Night: Rhythm & Verse',
      category: 'Cultural',
      venue: 'Open Air Amphitheatre',
      event_date: '2027-02-14 17:30',
      capacity: 300,
      booked_count: 215,
      description: 'Live music, stand-up comedy, spoken word, and student band performances.'
    },
    {
      title: 'Cloud & Distributed Systems Colloquium',
      category: 'Seminar',
      venue: 'Seminar Hall 301',
      event_date: '2027-02-22 14:00',
      capacity: 80,
      booked_count: 45,
      description: 'Industry talk and Q&A on GPU scheduling, observability, and resilient microservices.'
    },
    {
      title: 'Campus Football & Athletics League',
      category: 'Sports',
      venue: 'Main Sports Ground',
      event_date: '2027-03-03 07:30',
      capacity: 200,
      booked_count: 128,
      description: 'Inter-department football knockouts, sprint relays, and endurance challenges.'
    }
  ];

  const insertMany = db.transaction((items) => {
    for (const item of items) {
      insertEvent.run(item);
    }
  });
  insertMany(sampleEvents);

  const insertReg = db.prepare(`
    INSERT OR IGNORE INTO registrations (event_id, student_roll_no, student_name, student_email, status)
    VALUES (?, ?, ?, ?, 'CONFIRMED')
  `);
  insertReg.run(1, '1023101', 'Aarav Kulkarni', 'aarav.k@campus.edu');
  insertReg.run(1, '1023102', 'Meera Nair', 'meera.n@campus.edu');
  insertReg.run(2, '1023103', 'Rohan Deshmukh', 'rohan.d@campus.edu');

  console.log(`Seeded database successfully at ${dbPath}`);
} else {
  console.log(`Database already contains ${existing.count} events at ${dbPath}`);
}

db.close();
