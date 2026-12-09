import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { currentPeriod } from "@/lib/ph";

// PATCH /api/clients/[id] — edit client, toggle Active/Disconnected/Suspended
export async function PATCH(req: Request, { params }: { params: { id: string } }) {
  const b = await req.json();
  const data: any = {};
  if (b.name !== undefined) data.name = b.name;
  if (b.phone !== undefined) data.phone = b.phone || null;
  if (b.email !== undefined) data.email = b.email || null;
  if (b.address !== undefined) data.address = b.address || null;
  if (b.pppoeProfile !== undefined) data.pppoeProfile = b.pppoeProfile || null;
  if (b.speed !== undefined) data.speed = b.speed || null;
  if (b.monthlyFee !== undefined) data.monthlyFee = Number(b.monthlyFee);
  if (b.status !== undefined) {
    data.status = b.status;
    if (b.status === "DISCONNECTED") {
      data.disconnectedAt = new Date();
      data.disconnectReason = b.disconnectReason || "manual disconnect";
    } else {
      data.disconnectedAt = null;
      data.disconnectReason = null;
    }
  }
  if (b.disconnectReason !== undefined && !b.status) data.disconnectReason = b.disconnectReason;
  if (b.notes !== undefined) data.notes = b.notes;
  if (b.installedAt !== undefined) {
    const d = b.installedAt ? new Date(b.installedAt) : null;
    if (d && Number.isNaN(d.getTime())) return NextResponse.json({ error: "invalid installedAt" }, { status: 400 });
    data.installedAt = d;
  }
  const c = await prisma.client.update({ where: { id: params.id }, data });
  // Due date lives on the current period's invoice: update it, or create it if missing.
  let invoiceUpdated = false;
  if (b.dueDate !== undefined) {
    const d = new Date(b.dueDate);
    if (Number.isNaN(d.getTime())) return NextResponse.json({ error: "invalid dueDate" }, { status: 400 });
    const period = currentPeriod();
    await prisma.invoice.upsert({
      where: { clientId_period: { clientId: params.id, period } },
      create: { clientId: params.id, period, amount: c.monthlyFee, dueDate: d, status: "UNPAID" },
      update: { dueDate: d }
    });
    invoiceUpdated = true;
  }
  return NextResponse.json({ ...c, invoiceUpdated });
}

export async function DELETE(_: Request, { params }: { params: { id: string } }) {
  await prisma.client.delete({ where: { id: params.id } });
  return NextResponse.json({ ok: true });
}
