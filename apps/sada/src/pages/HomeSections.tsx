import { useI18n } from "@pf/core/react/i18n";
import { useQuery } from "@pf/core/react/query";
import { Link } from "@pf/core/react/router";
import { useRef } from "react";
import { api } from "../api/services";
import type { EventSummary } from "../api/types";
import { EventCard, EventCardSkeleton } from "../components/EventCard";
import { Icon, type IconName } from "../components/Icon";
import { Poster } from "../components/Poster";
import { Countdown } from "../components/Timers";
import { ErrorState, Money, Skeleton } from "../components/ui";
import { CAT_ICON, CATEGORIES } from "../lib/event";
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
        <Skeleton h={120} r={20} />
      ) : items.length === 0 ? (
        <p className={h.emptyNote}>{t("tonight.none")}</p>
      ) : (
        <ul className={h.strip}>
          {items.map((e) => (
            <li key={e.id}>
              <Link to={`/events/${e.slug}`} className={h.stub}>
                <Poster event={e} variant="thumb" />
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
  const { t, l, lang } = useI18n();
  const q = useQuery("home:featured", () => api.events.featured(), {
    staleMs: 60_000,
  });
  const ref = useRef<HTMLUListElement>(null);
  const scroll = (dir: 1 | -1) => {
    const el = ref.current;
    if (!el) return;
    const rtl = getComputedStyle(el).direction === "rtl";
    const first = el.querySelector("li");
    const step = (first?.getBoundingClientRect().width ?? 320) + 16;
    el.scrollBy({
      left: dir * step * (rtl ? -1 : 1),
      behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "auto"
        : "smooth",
    });
  };
  const onKey = (e: React.KeyboardEvent) => {
    if (e.target !== e.currentTarget) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      // physical arrows: the right arrow shows what is further right on screen
      const el = ref.current!;
      const step =
        (el.querySelector("li")?.getBoundingClientRect().width ?? 320) + 16;
      el.scrollBy({
        left: e.key === "ArrowRight" ? step : -step,
        behavior: "smooth",
      });
    }
  };
  return (
    <section className={h.sec} aria-labelledby="feat-h">
      <div className={h.secHead}>
        <div>
          <h2 id="feat-h">{t("featured.title")}</h2>
          <p>{t("featured.sub")}</p>
        </div>
        <div className={h.carBtns}>
          <button
            className={h.carBtn}
            onClick={() => scroll(-1)}
            aria-label={t("common.prev")}
          >
            <Icon name="chevron-start" size={20} />
          </button>
          <button
            className={h.carBtn}
            onClick={() => scroll(1)}
            aria-label={t("common.next")}
          >
            <Icon name="chevron-end" size={20} />
          </button>
        </div>
      </div>
      {q.status === "error" ? (
        <ErrorState error={q.error} onRetry={q.refetch} compact />
      ) : q.status === "loading" ? (
        <Skeleton h={280} r={20} />
      ) : (
        <div
          role="region"
          aria-roledescription={t("featured.carousel")}
          aria-label={t("featured.title")}
        >
          <ul
            className={h.car}
            ref={ref}
            tabIndex={0}
            aria-label={t("featured.title")}
            onKeyDown={onKey}
          >
            {q.data?.map((e) => (
              <li key={e.id}>
                <Link to={`/events/${e.slug}`} className={h.slide}>
                  <Poster event={e} variant="hero" />
                  <span className={h.slideInfo}>
                    <span>
                      <Icon name="calendar" size={14} />{" "}
                      {dateTime(e.startsAt, lang)}
                    </span>
                    {e.hot && (
                      <span className={h.hotChip}>
                        <Icon name="fire" size={14} /> {t("card.queue")}
                      </span>
                    )}
                  </span>
                  <span className={h.slideCta}>
                    {e.minPrice > 0 && (
                      <>
                        <span className="sr-only">{l(e.title)}</span>
                        <Money value={e.minPrice} size="sm" />
                        <span aria-hidden="true">·</span>
                      </>
                    )}
                    {t("featured.cta")} <Icon name="arrow-end" size={18} />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function Categories() {
  const { t } = useI18n();
  return (
    <section className={h.sec} aria-labelledby="cats-h">
      <div className={h.secHead}>
        <h2 id="cats-h">{t("cats.title")}</h2>
      </div>
      <ul className={h.cats}>
        {CATEGORIES.map((c) => (
          <li key={c}>
            <Link to={`/events?category=${c}`} className={h.cat}>
              <i>
                <Icon name={CAT_ICON[c]} size={22} />
              </i>
              {t(`cat.${c}`)}
            </Link>
          </li>
        ))}
      </ul>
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
          <p>{t("soon.sub")}</p>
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
          {q.data!.items.map((e, i) => (
            <div key={e.id} className={h.soonItem}>
              <EventCard event={e} index={i} now={now} />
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

const STEPS: [IconName, string][] = [
  ["search", "how.1"],
  ["map", "how.2"],
  ["qr", "how.3"],
];

function How() {
  const { t } = useI18n();
  return (
    <section className={h.sec} aria-labelledby="how-h">
      <div className={h.secHead}>
        <h2 id="how-h">{t("how.title")}</h2>
      </div>
      <ol className={h.how}>
        {STEPS.map(([icon, k]) => (
          <li key={k}>
            <i>
              <Icon name={icon} size={24} />
            </i>
            <h3>{t(`${k}.title`)}</h3>
            <p>{t(`${k}.body`)}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function HomeSections() {
  const { t } = useI18n();
  return (
    <div className={`container ${h.sections}`}>
      <Tonight />
      <Featured />
      <Categories />
      <Soon />
      <How />
      <section className={h.orgCall} aria-labelledby="org-h">
        <div>
          <h2 id="org-h">{t("org.call.title")}</h2>
          <p>{t("org.call.body")}</p>
        </div>
        <Link to="/login?as=organizer">
          <Icon name="chart" size={18} /> {t("org.call.cta")}
        </Link>
      </section>
    </div>
  );
}
