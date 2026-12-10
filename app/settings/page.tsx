import SmsTest from "@/components/SmsTest";
import LogoutButton from "@/components/LogoutButton";
export default function Settings() {
  return (<div><div className="flex items-center justify-between mb-3"><h1 className="text-xl font-bold">Settings</h1><LogoutButton /></div><div className="card text-sm space-y-1">
    <p><b>ISP:</b> Cleantech ICT Solution Inc — {process.env.ISP_CONTACT ?? "09279282207"}</p>
    <p><b>Billing schedule:</b> cron <code>/api/cron/billing</code> runs <b>every 28th 8:00 AM</b> — creates invoices for all ACTIVE clients, due end-of-month.</p>
    <p><b>Reminder schedule:</b> cron <code>/api/cron/reminders</code> runs <b>daily 1:00 AM</b> — texts+emails UNPAID/OVERDUE invoices. Dedupes so each client gets a nudge at most every <b>{process.env.REMINDER_GAP_DAYS ?? 7} days</b> until paid. Overdue bills from previous months keep getting reminders too.</p>
    <p><b>Grace-period notice:</b> on the <b>5th</b> of each month, clients with past-due bills get an SMS/email: "You have 5 days grace period to make a payment (until the {process.env.DISCONNECT_DAY ?? 10}th). If payment has been done, disregard this message."</p>
    <p><b>Due-date SMS:</b> on each invoice&apos;s due date, unpaid clients get a "due today" reminder (bypasses the weekly gap, once per day).</p>
    <p><b>SMS:</b> textbee (free 300/mo, 50/day) via TEXTBEE_API_KEY. Fallback SEMAPHORE_API_KEY optional.</p>
    <p><b>Email:</b> set RESEND_API_KEY + EMAIL_FROM.</p>
    <p><b>Manual runs (any time):</b> add <code>?secret=YOUR_CRON_SECRET&limit=25</code> to either cron URL.</p>
  </div>
  <SmsTest />
  </div>);
}