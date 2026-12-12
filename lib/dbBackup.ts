import 'server-only';

import { randomBytes } from 'node:crypto';
import { query } from '@/lib/db';
import { BRAND_TITLE } from '@/lib/brand';

/**
 * Full data backup of every table in the public schema as one .sql file that can be run in the
 * Supabase SQL Editor. Each table is saved as JSON and inserted with json_populate_recordset, so dates,
 * numbers, JSON and text come back exactly. Tables are ordered so referenced rows are inserted first,
 * and id counters are moved past the restored ids at the end.
 *
 * The file holds data only: create the tables first with db-init.sql and the db-migration-*.sql files.
 */

const CHUNK = 500;

const ident = (name: string) => `"${name.replace(/"/g, '""')}"`;
const literal = (text: string) => `'${text.replace(/'/g, "''")}'`;

/** Table names, parents before children (by foreign key); cycles fall back to name order. */
async function tablesInRestoreOrder(): Promise<string[]> {
  const tables = (await query<{ name: string }>(`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY tablename`)).map(
    (r) => r.name,
  );
  const fks = await query<{ child: string; parent: string }>(
    `SELECT c.relname AS child, p.relname AS parent
     FROM pg_constraint k
     JOIN pg_class c ON c.oid = k.conrelid
     JOIN pg_class p ON p.oid = k.confrelid
     JOIN pg_namespace n ON n.oid = c.relnamespace
     WHERE k.contype = 'f' AND n.nspname = 'public' AND c.relname <> p.relname`,
  );
  const parents = new Map(tables.map((t) => [t, new Set<string>()]));
  for (const { child, parent } of fks) if (parents.has(child) && parents.has(parent)) parents.get(child)!.add(parent);

  const ordered: string[] = [];
  const done = new Set<string>();
  while (ordered.length < tables.length) {
    const ready = tables.filter((t) => !done.has(t) && [...parents.get(t)!].every((p) => done.has(p)));
    const next = ready.length ? ready : tables.filter((t) => !done.has(t)).slice(0, 1); // break a cycle
    for (const t of next) {
      ordered.push(t);
      done.add(t);
    }
  }
  return ordered;
}

/** Columns that can be inserted (generated columns are rebuilt by Postgres). */
async function insertableColumns(table: string): Promise<string[]> {
  const rows = await query<{ name: string }>(
    `SELECT column_name AS name FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name = ? AND is_generated = 'NEVER'
     ORDER BY ordinal_position`,
    [table],
  );
  return rows.map((r) => r.name);
}

/** Columns fed by a sequence or identity, to move their counters after the restore. */
async function sequenceColumns(): Promise<{ table: string; column: string }[]> {
  return query<{ table: string; column: string }>(
    `SELECT table_name AS "table", column_name AS "column" FROM information_schema.columns
     WHERE table_schema = 'public' AND (is_identity = 'YES' OR column_default LIKE 'nextval(%')
     ORDER BY table_name, column_name`,
  );
}

/** A dollar-quote tag that does not appear in `text`. */
function dollarTag(text: string) {
  let tag = '';
  do tag = `$bk${randomBytes(4).toString('hex')}$`;
  while (text.includes(tag));
  return tag;
}

/** Streams the backup file, one table at a time, so large tables never sit in memory at once. */
export function backupStream(adminName: string): ReadableStream<Uint8Array> {
  const enc = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const write = (s: string) => controller.enqueue(enc.encode(s));
      try {
        const tables = await tablesInRestoreOrder();
        write(
          [
            `-- ${BRAND_TITLE}: full database backup`,
            `-- Made ${new Date().toISOString()} by ${adminName.replace(/[\r\n]/g, ' ')}`,
            `-- Tables: ${tables.length}`,
            '--',
            '-- Contains personal details and admin password hashes. Store it somewhere private.',
            '--',
            '-- To restore into an EMPTY database:',
            '--   1. Create the tables: run db-init.sql and the db-migration-*.sql files from the project.',
            '--   2. Run this whole file in the Supabase SQL Editor. It runs as one transaction:',
            '--      if any row fails, nothing is changed.',
            '',
            'BEGIN;',
            '',
          ].join('\n'),
        );

        for (const table of tables) {
          const cols = await insertableColumns(table);
          const [{ n }] = await query<{ n: number }>(`SELECT COUNT(*) AS n FROM public.${ident(table)}`);
          write(`-- ${table}: ${n} rows\n`);
          if (!n || !cols.length) {
            write('\n');
            continue;
          }
          const colList = cols.map(ident).join(', ');
          for (let offset = 0; offset < n; offset += CHUNK) {
            const [{ data }] = await query<{ data: string }>(
              `SELECT COALESCE(json_agg(t), '[]')::text AS data
               FROM (SELECT ${colList} FROM public.${ident(table)} ORDER BY 1 LIMIT ${CHUNK} OFFSET ${offset}) t`,
            );
            const tag = dollarTag(data);
            write(
              `INSERT INTO public.${ident(table)} (${colList}) OVERRIDING SYSTEM VALUE\n` +
                `SELECT ${colList} FROM json_populate_recordset(NULL::public.${ident(table)}, ${tag}${data}${tag});\n`,
            );
          }
          write('\n');
        }

        const seqs = await sequenceColumns();
        if (seqs.length) write('-- Move id counters past the restored rows\n');
        for (const { table, column } of seqs) {
          const t = `public.${ident(table)}`;
          const c = ident(column);
          write(
            `SELECT setval(pg_get_serial_sequence(${literal(t)}, ${literal(column)}), ` +
              `COALESCE((SELECT MAX(${c}) FROM ${t}), 1), (SELECT MAX(${c}) FROM ${t}) IS NOT NULL);\n`,
          );
        }

        write('\nCOMMIT;\n');
        controller.close();
      } catch (err) {
        console.error('[backup] failed:', err instanceof Error ? err.message : err);
        // Leave the file visibly broken (no COMMIT), so a partial backup is never mistaken for a full one.
        write('\n-- BACKUP FAILED: this file is incomplete. Download it again.\n');
        controller.close();
      }
    },
  });
}
