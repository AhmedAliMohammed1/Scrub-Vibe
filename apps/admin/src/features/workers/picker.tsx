"use client";

import { useState } from "react";
import { fromMinor } from "@/features/money/format";
import type { Locale } from "@/lib/i18n";
import { savedRate } from "./rates";
import type { Job, WorkOptions } from "./types";

const field = "h-12 w-full min-w-0 border border-black/15 bg-white px-3 text-base";

type Props = { locale: Locale; options: WorkOptions; productId: number | null };

/** "Who made it?": one line per kind of work. Admins may change the price for this batch. */
export function WorkerPicker({ locale, options, productId }: Props) {
  const ar = locale === "ar";
  const [chosen, setChosen] = useState<Record<number, string>>({});
  return (
    <fieldset className="grid min-w-0 gap-2 rounded-xs border border-black/10 p-3">
      <legend className="px-1 text-sm font-bold">{ar ? "مين اشتغل فيها؟" : "Who made it?"}</legend>
      {options.jobs.map((job) => {
        const name = ar ? job.nameAr : job.nameEn;
        const workerId = Number(chosen[job.id]) || null;
        return (
          <div key={job.id} className={`grid items-end gap-2 ${options.canPrice ? "grid-cols-[minmax(0,1fr)_6.5rem]" : ""}`}>
            <label className="grid min-w-0 gap-1 text-sm font-bold">
              {name}
              <select
                name={`worker_${job.id}`}
                value={chosen[job.id] ?? ""}
                onChange={(event) => setChosen((current) => ({ ...current, [job.id]: event.target.value }))}
                className={field}
              >
                <option value="">{ar ? "— من غير —" : "— Nobody —"}</option>
                {options.workers.map((worker) => (
                  <option key={worker.id} value={worker.id}>{worker.name}</option>
                ))}
              </select>
            </label>
            {options.canPrice && (
              <Price
                key={`${job.id}-${workerId}`}
                locale={locale}
                name={`rate_${job.id}`}
                label={ar ? `سعر ${name} للقطعة` : `${name} price per piece`}
                saved={workerId ? savedRate(options.rates, job, workerId, productId) : null}
                disabled={!workerId}
              />
            )}
          </div>
        );
      })}
    </fieldset>
  );
}

/** Empty means the saved price, which is shown faintly inside the box. */
function Price({ locale, name, label, saved, disabled }: { locale: Locale; name: string; label: string; saved: number | null; disabled: boolean }) {
  const ar = locale === "ar";
  return (
    <label className="grid min-w-0 gap-1 text-sm font-bold">
      {ar ? "سعر القطعة" : "Per piece"}
      <input
        name={name}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        aria-label={label}
        placeholder={fromMinor(saved)}
        disabled={disabled}
        className={`${field} text-center tabular-nums disabled:bg-black/5`}
      />
    </label>
  );
}

/** The boxes for adding one worker to an order after the pieces were made. */
export function AssignFields({ locale, options, productId, quantity }: Props & { quantity: number }) {
  const ar = locale === "ar";
  const [jobId, setJobId] = useState(String(options.jobs[0]?.id ?? ""));
  const [workerId, setWorkerId] = useState("");
  const job: Job | undefined = options.jobs.find((item) => String(item.id) === jobId);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <label className="grid min-w-0 gap-1 text-sm font-bold">
        {ar ? "العامل" : "Worker"}
        <select name="worker" required value={workerId} onChange={(event) => setWorkerId(event.target.value)} className={field}>
          <option value="">{ar ? "اختار العامل…" : "Choose a worker…"}</option>
          {options.workers.map((worker) => (
            <option key={worker.id} value={worker.id}>{worker.name}</option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-bold">
        {ar ? "الشغلانة" : "Work"}
        <select name="job" required value={jobId} onChange={(event) => setJobId(event.target.value)} className={field}>
          {options.jobs.map((item) => (
            <option key={item.id} value={item.id}>{ar ? item.nameAr : item.nameEn}</option>
          ))}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-sm font-bold">
        {ar ? "كام قطعة؟" : "How many pieces?"}
        <input name="quantity" type="number" inputMode="numeric" min="1" max={quantity} required defaultValue={quantity} className={field} />
      </label>
      {options.canPrice && (
        <Price
          key={`${jobId}-${workerId}`}
          locale={locale}
          name="rate"
          label={ar ? "سعر القطعة" : "Price per piece"}
          saved={job && workerId ? savedRate(options.rates, job, Number(workerId), productId) : null}
          disabled={false}
        />
      )}
    </div>
  );
}
