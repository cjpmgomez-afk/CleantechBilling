import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { sendSMS, billingSMS, dueDateSMS, disconnectNoticeSMS } from "@/lib/sms";
import { sendEmail, billingHTML, disconnectHTML } from "@/lib/email";
import { checkCronAuth } from "@/lib/cron-auth";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const GAP_DAYS = Number(process.env.REMINDER_GAP_DAYS ?? 7); // don't re-text same invoice more than once per week

// Daily sweep: remind UNPAID/OVERDUE invoices for ACTIVE clients (any period).
// Dedupes per invoice via NotificationLog.
// On the DISCONNECT_NOTICE_DAY (5th) of each month, unpaid PAST bills get a
// final disconnection-notice SMS instead of the regular reminder.
export async function GET(req: Request) {
  const denied = checkCronAuth(req);
  if (denied) return denied;
  const { searchParams } = new URL(req.url);
  const period = searchParams.get("period"); // optional filter, else any
  const limit = Number(searchParams.get("limit") ?? 50);

  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const isDisconnectDay = now.getUTCDate() === Number(process.env.DISCONNECT_NOTICE_DAY ?? 5);
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const endOfToday = new Date(startOfToday.getTime() + 86400000);

  // Due-date invoices first, so they can't be pushed out by the daily limit.
  const dueToday = await prisma.invoice.findMany({
    where: {
      client: { status: "ACTIVE" },
      status: { in: ["UNPAID", "OVERDUE"] },
      dueDate: { gte: startOfToday, lt: endOfToday },
      ...(period ? { period } : {})
    },
    include: { client: true },
    orderBy: { client: { name: "asc" } }
  });
  const dueOnly = searchParams.get("dueOnly") === "1";
  const rest = dueOnly ? [] : await prisma.invoice.findMany({
    where: {
      client: { status: "ACTIVE" },
      id: { notIn: dueToday.map((i) => i.id) },
      ...(isDisconnectDay
        ? { OR: [
            { status: "OVERDUE" },
            { status: "UNPAID", dueDate: { lt: startOfMonth } }
          ] }
        : { status: { in: ["UNPAID", "OVERDUE"] } }),
      ...(period ? { period } : {})
    },
    include: { client: true },
    orderBy: { dueDate: "asc" },
    take: Math.max(0, limit - dueToday.length)
  });
  const invoices = [...dueToday, ...rest].slice(0, limit);
  let sent = 0, failed = 0, skipped = 0, dueSent = 0;
  for (const inv of invoices) {
    const c = inv.client;
    const due = inv.dueDate.toISOString().slice(0, 10);
    const isDueToday = due === today;
    const msg = isDueToday
      ? dueDateSMS(c.name, inv.amount, inv.period, due)
      : isDisconnectDay
        ? disconnectNoticeSMS(c.name, inv.amount, inv.period)
        : billingSMS(c.name, c.speed ?? "plan", inv.amount, inv.period, due);
    // Due-date SMS bypasses the weekly gap, but never repeats the same message twice.
    const last = await prisma.notificationLog.findFirst({
      where: { invoiceId: inv.id, channel: "SMS", status: "SENT" },
      orderBy: { createdAt: "desc" }
    });
    const recent = !!last && Date.now() - +last.createdAt < GAP_DAYS * 86400000;
    if (last && (last.message === msg || (!isDueToday && recent))) { skipped++; continue; }

    const sms = await sendSMS(c.phone, msg);
    await prisma.notificationLog.create({ data: {
      clientId: c.id, invoiceId: inv.id, channel: "SMS", provider: sms.provider,
      message: msg, status: sms.ok ? "SENT" : (sms.error?.includes("missing") ? "SKIPPED" : "FAILED"), error: sms.error ?? null
    }});
    if (c.email && process.env.RESEND_API_KEY) {
      const em = isDisconnectDay
        ? await sendEmail(c.email, `Grace Period Reminder ${inv.period} — ₱${inv.amount}`, disconnectHTML(c.name, inv.amount, inv.period))
        : await sendEmail(c.email, `Cleantech Billing ${inv.period} — ₱${inv.amount}`, billingHTML(c.name, c.speed ?? "plan", inv.amount, inv.period, due));
      await prisma.notificationLog.create({ data: {
        clientId: c.id, invoiceId: inv.id, channel: "EMAIL", provider: "resend",
        message: `to ${c.email}`, status: em.ok ? "SENT" : "FAILED", error: (em as any).error ?? null
      }});
    }
    sms.ok ? sent++ : failed++;
    if (isDueToday && sms.ok) dueSent++;
  }
  return NextResponse.json({ day: isDisconnectDay ? "disconnect-notice" : "reminder", period: period ?? "any", sent, failed, skipped, dueSent, total: invoices.length, gapDays: GAP_DAYS });
}