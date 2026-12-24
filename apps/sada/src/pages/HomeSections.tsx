import { useI18n } from "@pf/core/react/i18n";
import { useQuery } from "@pf/core/react/query";
import { Link } from "@pf/core/react/router";
import { api } from "../api/services";
import type { EventSummary } from "../api/types";
import { EventCard, EventCardSkeleton } from "../components/EventCard";
import { Icon } from "../components/Icon";
import { Countdown } from "../components/Timers";
import { ErrorState, Skeleton } from "../components/ui";
import { dateTime, eventTime, hms } from "../lib/fmt";
import { useNow } from "../lib/hooks";
import h from "./home.module.css";

function DoorsLine({ e, now }: { e: EventSummary; now: number }) {
  const { t, lang } = useI18n();
  const doors = Date.parse(e.doorsAt);
  const start = Date.parse(e.startsAt);
  if (now < doors)
    return (
      <span className={h.doors}>
        <Icon name="door" size={14} /> {t("tonight.doorsIn")}{" "}
        <b className="num">{hms(doors - now)}</b>
      </span>
    );
  if (now < start)
    return (
      <span className={h.doors}>
        <Icon name="clock-check" size={14} /> {t("tonight.open")} ·{" "}
        {t("tonight.startsIn")} <b className="num">{hms(start - now)}</b>
      </span>
    );
  return (
    <span className={h.doors}>
      <Icon name="play" size={14} /> {t("tonight.started")} ·{" "}
      <span className="num">{eventTime(e.startsAt, lang)}</span>
    </span>
  );
}

function Tonight() {
  const { t, l, lang } = useI18n();
  const q = useQuery(
    "home:tonight",
    () => api.events.list({ date: "today", limit: 12 }),
    { staleMs: 60_000 },
  );
  const now = useNow(1000);
  const items = q.data?.items.filter((e) => e.status !== "cancelled") ?? [];
  return (
    <section className={h.sec} aria-labelledby="tonight-h">
      <div className={h.secHead}>
        <div>
          <h2 id="tonight-h" className={h.live}>
            {t("tonight.title")}
          </h2>
          <p>{t("tonight.sub")}</p>
        </div>
        <Link to="/events?date=today" className={h.more}>
          {t("common.seeAll")} <Icon name="chevron-end" size={16} />
        </Link>
      </div>
      {q.status === "error" ? (
        <ErrorState error={q.error} onRetry={q.refetch} compact />
      ) : q.status === "loading" ? (
        <Skeleton h={120} r={0} />
      ) : items.length === 0 ? (
        <p className={h.emptyNote}>{t("tonight.none")}</p>
      ) : (
        <ul className={h.strip}>
          {items.map((e) => (
            <li key={e.id}>
              <Link to={`/events/${e.slug}`} className={h.stub}>
                <span className={h.stubMeta}>
                  <h3>{l(e.title)}</h3>
                  <p>
                    {l(e.venue.name)} ·{" "}
                    <span className="num">{dateTime(e.startsAt, lang)}</span>
                  </p>
                  <DoorsLine e={e} now={now} />
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function Featured() {
  const { t } = useI18n();
  const q = useQuery("home:featured", () => api.events.featured(), { staleMs: 60_000 });
  const now = useNow(60_000);
  return (
    <section className={h.sec} aria-labelledby="feat-h">
      <h2 id="feat-h">{t("featured.title")}</h2>
      {q.status === "error" ? (
        <ErrorState error={q.error} onRetry={q.refetch} compact />
      ) : q.status === "loading" ? (
        <EventCardSkeleton />
      ) : (
        <div className={h.list}>
          {q.data!.slice(0, 3).map((e) => (
            <EventCard key={e.id} event={e} now={now} />
          ))}
        </div>
      )}
    </section>
  );
}

function Soon() {
  const { t } = useI18n();
  const q = useQuery(
    "home:soon",
    () => api.events.list({ status: "coming_soon", limit: 6 }),
    { staleMs: 60_000 },
  );
  const now = useNow(1000);
  if (q.status === "success" && q.data!.items.length === 0) return null;
  return (
    <section className={h.sec} aria-labelledby="soon-h">
      <div className={h.secHead}>
        <div>
          <h2 id="soon-h">{t("soon.title")}</h2>
        </div>
      </div>
      {q.status === "error" ? (
        <ErrorState error={q.error} onRetry={q.refetch} compact />
      ) : q.status === "loading" ? (
        <div className={h.soon}>
          <EventCardSkeleton />
        </div>
      ) : (
        <div className={h.soon}>
          {q.data!.items.map((e) => (
            <div key={e.id} className={h.soonItem}>
              <EventCard event={e} now={now} />
              <div className={h.soonCd}>
                <span>{t("soon.opens")}</span>
                <Countdown to={Date.parse(e.onSaleAt)} now={now} />
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export default function HomeSections() {
  return (
    <div className={`container ${h.sections}`}>
      <Tonight />
      <Soon />
      <Featured />
    </div>
  );
}
