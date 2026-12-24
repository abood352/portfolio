# موعد · Mawid

Clinic appointment booking — find a doctor by specialty, city, insurer or language, pick a 20-minute slot that
respects prayer breaks, book for yourself or your family, and follow your place in the queue on the day — plus a
reception dashboard for the clinic (including phone and walk-in booking). Frontend-only with an in-browser mock API, deployed at
`https://abdulhadi.review/projects/mawid/`. Arabic (RTL) first with English, light/dark, phone-first.

Payments, insurance approval, the one-time SMS code, the video call and the queue updates are all simulated: no money
is taken, no message is sent, no insurer is contacted and nobody's identity is verified. Clinics, doctors, patients
and prices are sample data.

```bash
npm run dev:mawid       # from the repo root → http://localhost:5188/projects/mawid/
npm run build           # from the repo root → dist/projects/mawid/
```

**Try it:** sign in as the demo patient هند (`0551234567`, code `1234`). Your appointments show a visit on the next
open slot, normally today about 1½–2 hours ahead (inside the 2-hour window, so cancelling is refused; late in the
evening it falls on a later day) and a child's appointment in about five days. Search doctors,
book a new visit in the 4-step wizard with insurance (20% copay, capped at 100 SAR) or card (+15% VAT), then
reschedule it, copy its details and add it to your calendar. Then sign in as reception (`0500002222`, code `1234`), open the day
timeline, check a patient in, start and complete the visit, add a phone or walk-in booking, export the day as CSV or
print the day sheet, block a doctor's time and look at the week's no-show rate; the patient's appointment page shows the
queue position update.

Demo accounts: one-tap buttons on the sign-in page; the code is shown on screen in mock mode (`1234`).
The demo database lives in localStorage and is reseeded on the first load of a new day. Adding `?dev` to the address
shows a panel for the mock's settings.

## Structure

```
src/
  api/          types.ts · services.ts · clinic.ts (20-min slots, prayer breaks, copay & VAT, cancel rule, .ics — shared by UI and mock)
  mock/         server.ts (auth, directory, appointments, queue, reception) · seed.ts (8 clinics, 36 doctors, relative dates) · none.ts (real-API builds)
  state/        session (phone OTP) · booking (wizard draft) · guard (sign-in redirect) · store
  components/   Shell · DoctorCard · Slots · Monogram · MemberForm · StatusBadge · Radio · Icon · DevPanel · ui
  lib/          fmt (dates, Hijri, .ics download, clipboard) · hooks
  pages/        Home · Doctors · Doctor · Book · Appointments · Appointment · Family · Auth · Account · clinic/Clinic · NotFound
docs/           api-contract.md · database-schema.md · architecture.md
```

Switch to a real backend with `VITE_USE_MOCK=false` and `VITE_API_URL=…` (see `docs/architecture.md`).
