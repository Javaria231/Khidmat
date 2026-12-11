# BMKC Appointment Booking & Token Queue

This is a separately deployable Next.js application for patient appointments and clinic queues. The existing BMKC public information portal remains at the repository root and is not modified by this app. Deploy this folder as its own Vercel project by setting the project **Root Directory** to `appointment-system`; the public portal can link to that deployment when it is ready.

## Current scope

- Patient registration and login through Supabase Auth.
- Facility, department, and doctor catalog read from the existing BMKC tables.
- Schedule-based availability and atomic appointment/token allocation.
- Patient appointment dashboard and cancellation.
- Queue tracking with Supabase Realtime updates.
- Staff overview, schedule management, appointment filters, and live queue controls.
- No email notifications, walk-ins, payments, records, or messaging.

## Supabase setup

1. Confirm the target Supabase project and inspect its actual `facilities`, `departments`, and `doctors` tables. The local portal schema is documented in `../supabase/schema.sql`, but this application does not assume that it matches the deployed project.
2. Review `supabase/migrations/001_booking_and_queue.sql`. It adds booking-only tables and functions that reference the existing catalog. The migration is **not applied automatically**. Apply it manually to the intended Supabase project after checking those foreign-key targets. It changes database structure and policies, so review it before applying it to any production project.
3. Enable email/password sign-in in Supabase Auth. The migration creates a patient profile for each new Auth user. Configure the confirmation URL and allowed redirect URLs for local development and the independently deployed Vercel app.
4. Provision the first staff account only after registering it through Supabase Auth. Find its UUID in the Auth users table, then assign the role in the SQL editor:

   ```sql
   insert into public.booking_staff_roles (user_id, role, active)
   values ('AUTH_USER_UUID', 'admin', true);
   ```

   Staff roles cannot be assigned through the application. Keep this table restricted to trusted database administrators.
5. Configure these values in `appointment-system/.env.local` and the booking app's Vercel project settings:

   ```dotenv
   NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
   SUPABASE_SERVICE_ROLE_KEY=YOUR_SERVICE_ROLE_KEY
   ```

   The service-role key is used only by the server-side public catalog route. Never expose it in client code or under a `NEXT_PUBLIC_` variable. Patient and staff actions use the anon key plus the signed-in user's token, so the new booking tables' RLS policies apply.

### Schedule data

The portal's current doctor days/timings are free-text display values. They are not converted automatically into booking schedules because those values may be ambiguous or stale. Staff must configure structured weekly hours in the appointment app before patients can book that doctor. Date exceptions can mark a doctor unavailable or configure alternate hours. Changes that conflict with existing confirmed appointments are rejected by database triggers; staff must resolve the conflict explicitly.

## Local development

From this directory:

```bash
npm install
npm run dev
```

The app runs at `http://localhost:3000`. The portal at the repository root has its own package and deployment settings.

## Checks

```bash
npm run typecheck
npm run lint
npm run build
```

The SQL functions serialize token allocation on the doctor/date queue row, check schedule and capacity within the transaction, and retain cancelled token numbers. Queue changes are performed through guarded database functions. Patient reads are restricted by `auth.uid()`; staff access requires an active `booking_staff_roles` record.
