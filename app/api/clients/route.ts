import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { currentPeriod, isoDay, periodDueDate } from "@/lib/ph";
export async function GET() {
  const period = currentPeriod();
  const clients = await prisma.client.findMany({
    orderBy: { name: "asc" },
    include: { plan: true, invoices: { where: { period }, select: { dueDate: true }, take: 1 } }
  });
  const due = periodDueDate(period);
  return NextResponse.json(clients.map(({ invoices, ...c }) => ({
    ...c,
    installedDate: isoDay(c.installedAt),
    dueDate: invoices[0] ? isoDay(invoices[0].dueDate) : due,
    hasInvoice: invoices.length > 0
  })));
}
export async function POST(req: Request) {
  const b = await req.json();
  const c = await prisma.client.create({ data: {
    name: b.name, phone: b.phone || null, email: b.email || null, address: b.address || null,
    pppoeProfile: b.pppoeProfile || null, speed: b.speed || null,
    monthlyFee: Number(b.monthlyFee || 0),
    installedAt: b.installedAt ? new Date(b.installedAt) : null,
    status: b.status ?? "ACTIVE"
  }});
  return NextResponse.json(c);
}
