import { createClient } from '@supabase/supabase-js'
import { isHomeAssistant } from './homeAssistant.js'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

export const supabaseConfigError = !isHomeAssistant && (!supabaseUrl || !supabaseAnonKey)
  ? new Error('Supabase is not configured. Check VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
  : null

export const supabase = isHomeAssistant || supabaseConfigError
  ? null
  : createClient(supabaseUrl, supabaseAnonKey)
