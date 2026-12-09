import Link from 'next/link';
import { notFound } from 'next/navigation';
import { getClientDetail, listBriefs } from '@/lib/queries';
import { formatDuration, formatMoney, formatDate, formatDateTime } from '@/lib/format';
import {
  updateClient,
  addMapping,
  updateMapping,
  removeMapping,
  addOneOff,
  removeOneOff,
  issueInvoice,
  adjustWeek,
  archiveClient,
  unarchiveClient,
  billOneOffs,
} from '@/lib/actions';
import { BillFromForm } from '@/components/bill-from-form';
import { CurrencySelect } from '@/components/currency-select';
import { DeleteClientForm } from '@/components/delete-client-form';
import { BriefImportForm } from '@/components/brief-import-form';

export const dynamic = 'force-dynamic';

export default async function ClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [detail, briefList] = await Promise.all([getClientDetail(id), listBriefs(id)]);
  if (!detail) notFound();

  const { client, mappings, weeks, oneOffs, oneOffTotal, recentIntervals, settings, roundIncrementMin, currentWeekKey, invoiceCount } = detail;
  const billableWeeks = weeks.filter((w) => w.activeMs > 0 || w.billed || w.adjustHours !== 0);
  const stepH = Math.round((roundIncrementMin / 60) * 100) / 100;
  const isArchived = client.archived === 1;
  const totalMs = weeks.reduce((sum, w) => sum + w.activeMs, 0);
  const totalAdjustHours = weeks.reduce((sum, w) => sum + w.adjustHours, 0);

  return (
    <div className="space-y-10">
      <header className="flex items-center justify-between">
        <div>
          <Link href="/" className="text-xs text-slate-500 hover:underline">
            ← Overview
          </Link>
          <h1 className="text-2xl font-semibold">{client.name}</h1>
          <div className="text-xs text-slate-500">
            {formatMoney(client.hourlyRate, client.currency)}/hr default · weeks Mon–Sun ({settings.timezone})
          </div>
          <div className="mt-1 text-sm text-slate-300">
            Total hours: <span className="font-semibold">{formatDuration(totalMs)}</span>
            {totalAdjustHours !== 0 && (
              <span className="ml-2 text-xs text-amber-300">
                adj {totalAdjustHours > 0 ? '+' : ''}
                {Math.round(totalAdjustHours * 100) / 100}h
              </span>
            )}
          </div>
        </div>
      </header>

      {isArchived && (
        <div className="card border border-amber-700/50 bg-amber-950/30 text-sm text-amber-200">
          This client is archived — excluded from billing, the dashboard and the weekly auto-send.
          Restore them (below, under Client settings) before invoicing any work.
        </div>
      )}

      {/* Per-week billing */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Bill by week (Mon–Sun)</h2>
        {oneOffTotal > 0 && !isArchived && (
          <p className="text-xs text-slate-500">
            {formatMoney(oneOffTotal, client.currency)} of unbilled one-off charges — bill them with
            “Bill one-offs now” below, or they ride along when the weekly auto-send issues a week.
          </p>
        )}
        <div className="card overflow-x-auto">
          {billableWeeks.length === 0 ? (
            <div className="text-sm text-slate-400">No tracked activity yet. Run the agent to pull in time.</div>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-slate-400">
                <tr className="text-left">
                  <th className="pb-2">Week of</th>
                  <th className="pb-2 text-right">Time</th>
                  <th className="pb-2 text-right">Amount</th>
                  <th className="pb-2 text-right">Adjust (hrs)</th>
                  <th className="pb-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {billableWeeks.map((w) => {
                  const isCurrent = w.weekKey === currentWeekKey;
                  return (
                    <tr key={w.weekKey} className="border-t border-slate-800">
                      <td className="py-2">
                        <Link href={`/clients/${client.id}/week/${w.weekKey}`} className="hover:underline">
                          {w.weekKey}
                        </Link>
                        {isCurrent && <span className="ml-2 text-xs text-sky-400">this week</span>}
                      </td>
                      <td className="py-2 text-right">{formatDuration(w.activeMs)}</td>
                      <td className="py-2 text-right">
                        {formatMoney(w.amount, client.currency)}
                        {w.adjustHours !== 0 && (
                          <div className="text-xs text-amber-300">
                            adj {w.adjustHours > 0 ? '+' : ''}
                            {w.adjustHours}h
                          </div>
                        )}
                      </td>
                      <td className="py-2 text-right">
                        {w.billed ? (
                          <span className="text-slate-600">—</span>
                        ) : (
                          <div className="flex items-center justify-end gap-1">
                            <form action={adjustWeek} className="inline">
                              <input type="hidden" name="clientId" value={client.id} />
                              <input type="hidden" name="weekStart" value={w.weekKey} />
                              <input type="hidden" name="delta" value={-stepH} />
                              <button className="btn-ghost px-2" type="submit" aria-label="Reduce hours">
                                −
                              </button>
                            </form>
                            <form action={adjustWeek} className="inline-flex items-center gap-1">
                              <input type="hidden" name="clientId" value={client.id} />
                              <input type="hidden" name="weekStart" value={w.weekKey} />
                              <input
                                name="set"
                                type="number"
                                step="0.25"
                                defaultValue={w.adjustHours || ''}
                                placeholder="0"
                                className="input w-16 py-0.5 text-right"
                                aria-label="Set adjustment hours"
                              />
                              <button className="btn-ghost px-2" type="submit">
                                Set
                              </button>
                            </form>
                            <form action={adjustWeek} className="inline">
                              <input type="hidden" name="clientId" value={client.id} />
                              <input type="hidden" name="weekStart" value={w.weekKey} />
                              <input type="hidden" name="delta" value={stepH} />
                              <button className="btn-ghost px-2" type="submit" aria-label="Add hours">
                                +
                              </button>
                            </form>
                          </div>
                        )}
                      </td>
                      <td className="py-2 text-right">
                        {w.billed ? (
                          <span className="rounded bg-green-900/40 px-2 py-0.5 text-xs text-green-300">invoiced</span>
                        ) : isCurrent ? (
                          <span className="text-xs text-slate-500">in progress</span>
                        ) : isArchived ? (
                          <span className="text-xs text-slate-500">restore to invoice</span>
                        ) : (
                          <form action={issueInvoice} className="inline">
                            <input type="hidden" name="clientId" value={client.id} />
                            <input type="hidden" name="weekStart" value={w.weekKey} />
                            <input type="hidden" name="includeOneOffs" value="0" />
                            <button className="btn-primary" type="submit">Invoice</button>
                          </form>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t border-slate-700 font-semibold">
                  <td className="py-2">Total</td>
                  <td className="py-2 text-right">{formatDuration(totalMs)}</td>
                  <td colSpan={3} />
                </tr>
              </tfoot>
            </table>
          )}
        </div>
        <p className="text-xs text-slate-500">Time rounded up to {roundIncrementMin} min per project line.</p>
        <p className="text-xs text-slate-500">
          Adjust nudges the week's billable hours by a signed delta (step {stepH}h) — it rides on the
          final tracked total and is applied whether you invoice by hand or the weekly cron does.
        </p>
      </section>

      {/* Folder mappings */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Folders for this client</h2>
        <p className="text-xs text-slate-500">
          Each folder (and its subfolders) can have its own hourly rate (blank = client default
          {' '}{formatMoney(client.hourlyRate, client.currency)}/hr) and its own “bill from” cutoff to
          exclude earlier time (e.g. a non-billable call, manual review, or an agent run) — without
          touching the client’s other folders. Pick a date (time optional — blank means start of that
          day), or use “Now”.
        </p>
        <div className="space-y-2">
          {mappings.map((m) => (
            <div key={m.id} className="card space-y-2 py-3">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-mono text-sm">{m.path}</div>
                  {m.billFromMs > 0 && (
                    <div className="text-xs text-amber-300">
                      excluding time before {formatDateTime(m.billFromMs, settings.timezone)} ({settings.timezone})
                    </div>
                  )}
                </div>
                <form action={updateMapping} className="flex flex-wrap items-end gap-2">
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="clientId" value={client.id} />
                  <div className="w-36">
                    <label className="label">Label</label>
                    <input name="label" defaultValue={m.label ?? ''} className="input" />
                  </div>
                  <div className="w-24">
                    <label className="label">Rate/hr</label>
                    <input name="hourlyRate" type="number" step="0.01" defaultValue={m.hourlyRate ?? ''} placeholder="default" className="input" />
                  </div>
                  <button className="btn-ghost" type="submit">Save</button>
                </form>
                <form action={removeMapping}>
                  <input type="hidden" name="id" value={m.id} />
                  <input type="hidden" name="clientId" value={client.id} />
                  <button className="btn-danger" type="submit">Remove</button>
                </form>
              </div>
              <BillFromForm mappingId={m.id} clientId={client.id} />
            </div>
          ))}
          <form action={addMapping} className="card flex flex-wrap items-end gap-2">
            <input type="hidden" name="clientId" value={client.id} />
            <div className="flex-1 min-w-[14rem]">
              <label className="label">Folder path</label>
              <input name="path" placeholder="C:\Users\you\work\acme" className="input" required />
            </div>
            <div className="w-36">
              <label className="label">Label (optional)</label>
              <input name="label" className="input" />
            </div>
            <div className="w-24">
              <label className="label">Rate/hr</label>
              <input name="hourlyRate" type="number" step="0.01" placeholder="default" className="input" />
            </div>
            <button className="btn-ghost" type="submit">Add folder</button>
          </form>
        </div>
      </section>

      {/* One-off charges */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">One-off charges</h2>
        <p className="text-xs text-slate-500">
          Flat fees not based on tracked time (e.g. a fixed-price website). Added to the next invoice
          you issue for this client, or bill them on their own below.
        </p>
        {oneOffTotal > 0 && (
          isArchived ? (
            <p className="text-xs text-slate-500">
              {formatMoney(oneOffTotal, client.currency)} of unbilled one-off charges — restore this client before
              they can be invoiced.
            </p>
          ) : (
            <form action={billOneOffs}>
              <input type="hidden" name="clientId" value={client.id} />
              <button className="btn-primary" type="submit">
                Bill one-offs now ({formatMoney(oneOffTotal, client.currency)})
              </button>
            </form>
          )
        )}
        <div className="space-y-2">
          {oneOffs.map((o) => (
            <div key={o.id} className="card flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <div className="truncate">{o.description}</div>
                <div className="text-xs text-slate-500">{formatMoney(o.amount, client.currency)}</div>
              </div>
              <form action={removeOneOff}>
                <input type="hidden" name="id" value={o.id} />
                <input type="hidden" name="clientId" value={client.id} />
                <button className="btn-danger" type="submit">Remove</button>
              </form>
            </div>
          ))}
          <form action={addOneOff} className="card flex flex-wrap items-end gap-2">
            <input type="hidden" name="clientId" value={client.id} />
            <div className="flex-1 min-w-[14rem]">
              <label className="label">Description</label>
              <input name="description" placeholder="Website build (fixed fee)" className="input" required />
            </div>
            <div className="w-32">
              <label className="label">Amount ({client.currency})</label>
              <input name="amount" type="number" step="0.01" className="input" required />
            </div>
            <button className="btn-ghost" type="submit">Add charge</button>
          </form>
        </div>
      </section>

      {/* Briefs */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Briefs</h2>
        <p className="text-xs text-slate-500">
          A costed piece of work to bill against. Upload the estimate you sent the client, or paste it in.
        </p>
        {briefList.length > 0 && (
          <div className="space-y-2">
            {briefList.map((b) => (
              <div key={b.brief.id} className="card flex flex-wrap items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <Link href={`/briefs/${b.brief.id}`} className="font-medium hover:underline">
                    {b.brief.title}
                  </Link>
                  <div className="text-xs text-slate-500">
                    {b.milestoneCount} items · {b.hoursLow}–{b.hoursHigh} hrs ·{' '}
                    {formatMoney(b.amountLow, b.brief.currency)}–{formatMoney(b.amountHigh, b.brief.currency)} ·{' '}
                    {b.brief.billingMode === 'fixed' ? 'fixed price' : 'time & materials'}
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
        <BriefImportForm
          clientId={client.id}
          defaultCurrency={client.currency}
          defaultRate={client.hourlyRate}
          folders={mappings.map((m) => ({ id: m.id, label: m.label ?? m.path }))}
        />
      </section>

      {/* Settings */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Client settings</h2>
        <form action={updateClient} className="card grid gap-3 sm:grid-cols-2">
          <input type="hidden" name="id" value={client.id} />
          <div>
            <label className="label">Name</label>
            <input name="name" defaultValue={client.name} className="input" required />
          </div>
          <div>
            <label className="label">Rate / hr</label>
            <input name="hourlyRate" type="number" step="0.01" defaultValue={client.hourlyRate} className="input" />
          </div>
          <div>
            <label className="label">Currency</label>
            <CurrencySelect name="currency" defaultValue={client.currency} />
            <p className="mt-1 text-xs text-slate-500">
              Invoices already issued keep the currency they were issued in.
            </p>
          </div>
          <div>
            <label className="label">Rounding override (min, blank = default {settings.defaultRoundIncrementMin})</label>
            <input
              name="roundIncrementMin"
              type="number"
              defaultValue={client.roundIncrementMin ?? ''}
              className="input"
            />
          </div>
          <div>
            <label className="label">Client email</label>
            <input name="email" defaultValue={client.email ?? ''} className="input" />
          </div>
          <div>
            <label className="label">Client address</label>
            <input name="address" defaultValue={client.address ?? ''} className="input" />
          </div>
          <div className="sm:col-span-2 flex items-center justify-between">
            <button className="btn-primary" type="submit">
              Save
            </button>
          </div>
        </form>
        <div className="flex flex-wrap items-center gap-3">
          {isArchived ? (
            <form action={unarchiveClient}>
              <input type="hidden" name="id" value={client.id} />
              <button className="btn-primary" type="submit">
                Restore client
              </button>
            </form>
          ) : (
            <form action={archiveClient}>
              <input type="hidden" name="id" value={client.id} />
              <button className="btn-ghost" type="submit">
                Archive client
              </button>
            </form>
          )}
          <DeleteClientForm clientId={client.id} clientName={client.name} invoiceCount={invoiceCount} />
        </div>
      </section>

      {/* Recent sessions */}
      {recentIntervals.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-slate-400">Recent sessions</h2>
          <div className="card space-y-1 text-sm">
            {recentIntervals.map((it) => (
              <div key={`${it.sessionId}-${it.startMs}`} className="flex items-center justify-between border-b border-slate-800/60 py-1 last:border-0">
                <span className="text-slate-400">{formatDate(it.endMs, settings.timezone)}</span>
                <span className="truncate px-3 font-mono text-xs text-slate-500">{it.cwd}</span>
                <span>{formatDuration(it.activeMs)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
