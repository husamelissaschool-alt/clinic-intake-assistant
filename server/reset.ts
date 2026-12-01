// Deletes the database file and creates it again from schema.sql and seed.sql.
// Run with:  npm run db:reset   (stop the server first, or Windows will not let the file go)
import { rmSync } from 'node:fs'
import { DB_PATH, openDatabase } from './db.ts'

rmSync(DB_PATH, { force: true })
openDatabase().close()
console.log('The database was reset to the sample patients.')
