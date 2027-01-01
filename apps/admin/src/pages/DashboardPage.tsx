import { useCallback, useState } from "react";
import { Link } from "react-router";
import { Badge, Banner, Button, DEFAULT_TIME_ZONE, formatShortDateYear } from "@kcom/ui";
import { useAuth } from "../auth/AuthProvider";
import { capsuleEditPath, listDrafts } from "../capsules/api";
import type { CapsuleSummary } from "../capsules/api";
import { addDays, lagosDay, shortDayLabel } from "../capsules/days";
import { Async, AsyncPanel, AsyncTile } from "../dashboard/Async";
import {
  loadActivity,
  loadCapsulesOn,
  loadPublished,
  loadSubscribers,
  loadUpcomingCapsules,
} from "../dashboard/api";
import { activityWhen, comingUp, draftsOf, greeting } from "../dashboard/summary";
import { Panel, PanelRow } from "../dashboard/widgets";
import { getDonationSummary } from "../donations/api";
import { formatNaira, fromPaidGifts } from "../donations/format";
import { upcomingEventsSummary } from "../events/api";
import { navFor } from "../shell/nav";

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const newCapsulePath = (day: string) => `/capsules/new?day=${day}`;
const DRAFTS_SHOWN = 5;

/**
 * Landing page: today's capsule, what is coming up, drafts and the key numbers. Every tile and
 * panel loads its own data, so a failing request only breaks the one place that asked for it.
 */
export function DashboardPage() {
  // Fixed for this visit, so the loaders below stay stable and nothing refetches on re-render.
  const [now] = useState(() => new Date());
  const today = lagosDay(now);
  const tomorrow = addDays(today, 1);
  const { user } = useAuth();
  // Whoever can open the Donations page gets its tile; nobody else even asks for the figures.
  const seesDonations = !!user && navFor(user.role).some((item) => item.path === "/donations");

  return (
    <section className="kc-dash">
      <header className="kc-dash__head">
        <h1>{greeting(now)}</h1>
        <Link className="kc-btn kc-btn--primary" to="/capsules/new">
          New capsule
        </Link>
      </header>

      <div className="kc-dash__stats">
        <SubscribersTile />
        <PublishedTile />
        <EventsTile />
        {seesDonations && <DonationsTile />}
        <TomorrowNotice tomorrow={tomorrow} />
      </div>
      <div className="kc-dash__panels">
        <ComingUpPanel today={today} />
        <DraftsPanel />
      </div>
      <ActivityPanel now={now} />
    </section>
  );
}

function SubscribersTile() {
  return (
    <AsyncTile label="Subscribers" load={loadSubscribers}>
      {(s) => (
        <>
          <span className="kc-stat__value">{s.confirmed.toLocaleString("en")}</span>
          <span className="kc-stat__note">{`+${s.addedThisMonth.toLocaleString("en")} this month`}</span>
        </>
      )}
    </AsyncTile>
  );
}

function PublishedTile() {
  return (
    <AsyncTile label="Published capsules" load={loadPublished}>
      {(p) => (
        <>
          <span className="kc-stat__value">{p.published.toLocaleString("en")}</span>
          <span className="kc-stat__note">{`${p.publishedThisMonth.toLocaleString("en")} this month`}</span>
        </>
      )}
    </AsyncTile>
  );
}

/** A heads-up spanning the stats row when tomorrow's capsule is not written, or that it could not be checked. */
function TomorrowNotice({ tomorrow }: { tomorrow: string }) {
  const load = useCallback(() => loadCapsulesOn(tomorrow), [tomorrow]);
  return (
    <Async
      load={load}
      loading={null}
      error={(retry) => (
        <Banner
          variant="danger"
          className="kc-dash__notice"
          action={
            <Button variant="tertiary" size="sm" onClick={retry}>
              Try again
            </Button>
          }
        >
          Couldn’t check tomorrow’s capsule.
        </Banner>
      )}
    >
      {(capsules) =>
        capsules.length === 0 && (
          <Banner
            className="kc-dash__notice"
            action={
              <Link className="kc-btn kc-btn--tertiary" to={newCapsulePath(tomorrow)}>
                Write it now
              </Link>
            }
          >
            Tomorrow’s Capsule ({shortDayLabel(tomorrow)}) isn’t written yet. It goes live at
            midnight (WAT).
          </Banner>
        )
      }
    </Async>
  );
}

function EventsTile() {
  return (
    <AsyncTile label="Upcoming events" load={upcomingEventsSummary}>
      {(events) => (
        <>
          <span className="kc-stat__value">{events.total}</span>
          <span className="kc-stat__note">
            {events.next
              ? `Next: ${shortDayLabel(lagosDay(events.next)).slice(4)}`
              : "None planned"}
          </span>
        </>
      )}
    </AsyncTile>
  );
}

function DonationsTile() {
  return (
    <AsyncTile label="Donations this month" to="/donations" load={getDonationSummary}>
      {(d) => (
        <>
          <span className="kc-stat__value kc-stat__value--money">{formatNaira(d.paidKobo)}</span>
          <span className="kc-stat__note">{fromPaidGifts(d.paidCount)}</span>
        </>
      )}
    </AsyncTile>
  );
}

function ComingUpPanel({ today }: { today: string }) {
  const load = useCallback(() => loadUpcomingCapsules(today), [today]);
  const dayName = (day: string) =>
    day === today ? "Today" : shortDayLabel(day).split(" ").slice(0, 2).join(" ");
  return (
    <AsyncPanel title="Coming up" load={load}>
      {(capsules: CapsuleSummary[]) => (
        <Panel title="Coming up">
          {comingUp(capsules, new Date()).map(({ day, capsule }) => (
            <PanelRow
              key={day}
              lead={dayName(day)}
              trail={
                <Badge variant={capsule?.status ?? "missing"}>
                  {capsule ? cap(capsule.status) : "Missing"}
                </Badge>
              }
            >
              {capsule ? (
                <Link to={capsuleEditPath(capsule.id)}>{capsule.title}</Link>
              ) : (
                <Link to={newCapsulePath(day)}>Not written yet</Link>
              )}
            </PanelRow>
          ))}
        </Panel>
      )}
    </AsyncPanel>
  );
}

function DraftsPanel() {
  return (
    <AsyncPanel title="Drafts" load={listDrafts}>
      {(all) => {
        const drafts = draftsOf(all);
        return (
          <Panel title="Drafts" empty="No drafts. Everything is scheduled or published.">
            {drafts.length > 0 &&
              drafts.slice(0, DRAFTS_SHOWN).map((c) => (
                <PanelRow
                  key={c.id}
                  lead={formatShortDateYear(c.publishAt, { timeZone: DEFAULT_TIME_ZONE })}
                >
                  <Link to={capsuleEditPath(c.id)}>{c.title}</Link>
                </PanelRow>
              ))}
            {drafts.length > DRAFTS_SHOWN && (
              <p className="kc-panel__more">
                <Link to="/capsules">All {drafts.length} drafts</Link>
              </p>
            )}
          </Panel>
        );
      }}
    </AsyncPanel>
  );
}

function ActivityPanel({ now }: { now: Date }) {
  return (
    <AsyncPanel title="Recent activity" load={loadActivity}>
      {(items) => (
        <Panel title="Recent activity" empty="Nothing yet.">
          {items.map((a, i) => (
            <PanelRow
              key={`${a.at}-${i}`}
              lead={activityWhen(a.at, now)}
              trail={a.badge && <Badge variant="scheduled">{a.badge}</Badge>}
            >
              {a.href ? <Link to={a.href}>{a.text}</Link> : a.text}
            </PanelRow>
          ))}
        </Panel>
      )}
    </AsyncPanel>
  );
}
