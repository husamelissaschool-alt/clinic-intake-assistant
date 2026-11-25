import { createClient } from '@supabase/supabase-js'

// These two values are public by design. The publishable key identifies the app and carries
// very little privilege; what a signed-in nurse may read is decided by the database rules.
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

/** null means the app is not connected yet and runs on the bundled sample data. */
export const supabase = url && key ? createClient(url, key) : null
