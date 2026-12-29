import { useEffect, useState } from "react";
import {
  bookSession,
  cancelBooking,
  chooseProfile,
  getAvailability,
  getBookings,
  getCalendar,
  getDay,
  getMe,
  login,
  logout,
  setupPassword,
} from "./api.js";

const THEME_KEY = "lonsdalehq-theme";
const NAV_ITEMS = [
  { name: "home", path: "/", label: "Home" },
  { name: "bookings", path: "/bookings", label: "My bookings" },
  { name: "availability", path: "/availability", label: "Availability" },
  { name: "rules", path: "/rules", label: "Rules" },
];

function readTheme() {
  try {
    return localStorage.getItem(THEME_KEY) === "dark" ? "dark" : "light";
  } catch (error) {
    return "light";
  }
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch (error) {}
}

function usePath() {
  const [path, setPath] = useState(window.location.pathname);

  useEffect(() => {
    function onPop() {
      setPath(window.location.pathname);
    }
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  function go(next) {
    if (next !== window.location.pathname) {
      window.history.pushState({}, "", next);
    }
    setPath(next);
  }

  return [path, go];
}

function parseRoute(path) {
  const parts = path.split("/").filter(Boolean);
  if (parts[0] === "login") return { name: "login" };
  if (parts[0] === "setup") return { name: "setup" };
  if (parts[0] === "bookings") return { name: "bookings" };
  if (parts[0] === "availability") return { name: "availability" };
  if (parts[0] === "rules") return { name: "rules" };
  if (parts[0] === "book" && parts[1] && parts[2]) {
    return { name: "day", itemId: Number(parts[1]), day: parts[2] };
  }
  if (parts[0] === "book" && parts[1]) {
    return { name: "calendar", itemId: Number(parts[1]) };
  }
  return { name: "home" };
}

function navIsActive(route, name) {
  if (name === "home") {
    return route.name === "home" || route.name === "calendar" || route.name === "day";
  }
  return route.name === name;
}

export default function App() {
  const [path, go] = usePath();
  const route = parseRoute(path);
  const [me, setMe] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [theme, setTheme] = useState(readTheme);

  async function refreshMe() {
    const next = await getMe();
    setMe(next);
    return next;
  }

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    refreshMe().catch((error) => setLoadError(error.message));
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [path]);

  if (loadError) {
    return <p className="panel error">{loadError}</p>;
  }
  if (!me) {
    return (
      <section className="welcome">
        <h2>Loading</h2>
      </section>
    );
  }

  async function afterAuth() {
    await refreshMe();
    go("/");
  }

  function openNav(item) {
    if (item.name !== "home" && item.name !== "rules" && !me.logged_in) {
      go("/login");
      return;
    }
    go(item.path);
  }

  return (
    <div className="app">
      <header className="site-header">
        <button className="brand" type="button" onClick={() => go("/")}>
          LonsdaleHQ
        </button>
        <nav className="nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.name}
              type="button"
              className={navIsActive(route, item.name) ? "active" : ""}
              onClick={() => openNav(item)}
            >
              {item.label}
            </button>
          ))}
        </nav>
        <div className="header-actions">
          <button
            className="theme-toggle"
            type="button"
            onClick={() => setTheme((current) => (current === "dark" ? "light" : "dark"))}
          >
            {theme === "dark" ? "Light mode" : "Dark mode"}
          </button>
          <div className="profile">
            {me.logged_in ? (
              <>
                <button
                  className="profile-button"
                  type="button"
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  {me.member_name || "Choose profile"}
                </button>
                {menuOpen ? (
                  <div className="profile-menu">
                    {me.members.map((member) => (
                      <button
                        key={member.id}
                        type="button"
                        className={member.id === me.member_id ? "active" : ""}
                        onClick={async () => {
                          await chooseProfile(member.id);
                          await refreshMe();
                          setMenuOpen(false);
                        }}
                      >
                        {member.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="menu-logout"
                      onClick={async () => {
                        await logout();
                        await refreshMe();
                        go("/");
                      }}
                    >
                      Log out
                    </button>
                  </div>
                ) : null}
              </>
            ) : (
              <button className="login-link" type="button" onClick={() => go("/login")}>
                Log in
              </button>
            )}
          </div>
        </div>
      </header>

      <div className="stage">
        <aside className="photo" aria-hidden="true">
          <img src="/background.jpg?v=family" alt="" />
        </aside>
        <main>
          <Page
            route={route}
            me={me}
            go={go}
            refreshMe={refreshMe}
            afterAuth={afterAuth}
          />
        </main>
      </div>
    </div>
  );
}

function Page({ route, me, go, refreshMe, afterAuth }) {
  if (me.needs_setup && route.name !== "setup") {
    return <SetupPage afterAuth={afterAuth} />;
  }
  if (route.name === "setup") {
    return me.needs_setup ? (
      <SetupPage afterAuth={afterAuth} />
    ) : (
      <LoginPage afterAuth={afterAuth} />
    );
  }
  if (route.name === "rules") {
    return <RulesPage />;
  }
  if (route.name === "login" || !me.logged_in) {
    if ((route.name === "home" || route.name === "rules") && !me.logged_in && !me.needs_setup) {
      return route.name === "rules" ? <RulesPage /> : <HomePage me={me} go={go} />;
    }
    if (!me.logged_in) {
      return me.needs_setup ? (
        <SetupPage afterAuth={afterAuth} />
      ) : (
        <LoginPage afterAuth={afterAuth} />
      );
    }
  }
  if (route.name === "bookings") {
    return <BookingsPage me={me} go={go} />;
  }
  if (route.name === "availability") {
    return <AvailabilityPage me={me} go={go} />;
  }
  if (route.name === "calendar") {
    return <CalendarPage itemId={route.itemId} me={me} go={go} />;
  }
  if (route.name === "day") {
    return <DayPage itemId={route.itemId} day={route.day} me={me} go={go} />;
  }
  return <HomePage me={me} go={go} refreshMe={refreshMe} />;
}

function SetupPage({ afterAuth }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    try {
      await setupPassword(password);
      await afterAuth();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <h2>Set the family password</h2>
      <p>Everyone will type this same password to get in.</p>
      {error ? <p className="error">{error}</p> : null}
      <form onSubmit={onSubmit}>
        <label htmlFor="password">Family password</label>
        <input
          id="password"
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <button className="primary" type="submit">
          Save password
        </button>
      </form>
    </section>
  );
}

function LoginPage({ afterAuth }) {
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    try {
      await login(password);
      await afterAuth();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel">
      <h2>Log in to get started</h2>
      <p>Enter the family password.</p>
      {error ? <p className="error">{error}</p> : null}
      <form onSubmit={onSubmit}>
        <label htmlFor="password">Family password</label>
        <input
          id="password"
          type="password"
          autoComplete="current-password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        <button className="primary" type="submit">
          Enter
        </button>
      </form>
    </section>
  );
}

function NeedProfile() {
  return (
    <section className="start">
      <h2>Choose your profile</h2>
      <p>Use the profile menu in the top right to see your options and bookings.</p>
    </section>
  );
}

function HomePage({ me, go }) {
  return (
    <>
      <section className="welcome">
        {me.member_name ? (
          <h2>Welcome, {me.member_name}</h2>
        ) : me.logged_in ? (
          <h2>Choose your profile</h2>
        ) : (
          <h2>Welcome</h2>
        )}
      </section>

      {!me.logged_in ? (
        <section className="start">
          <h2>Log in to get started</h2>
          <p>Enter the family password, then choose your profile in the top right.</p>
          <button className="primary" type="button" onClick={() => go("/login")}>
            Log in
          </button>
        </section>
      ) : !me.member_name ? (
        <NeedProfile />
      ) : (
        <>
          <section className="start">
            <h2>Book something</h2>
            <div className="option-grid">
              {me.items.map((item) => (
                <button
                  key={item.id}
                  className="option-card"
                  type="button"
                  onClick={() => go(`/book/${item.id}`)}
                >
                  <span>{item.name}</span>
                  <small>Open calendar</small>
                </button>
              ))}
            </div>
          </section>
          <section className="start">
            <h2>See the family schedule</h2>
            <p>Availability shows who has each session. My bookings is only yours.</p>
            <div className="home-links">
              <button className="primary" type="button" onClick={() => go("/availability")}>
                Availability
              </button>
              <button className="secondary" type="button" onClick={() => go("/bookings")}>
                My bookings
              </button>
              <button className="text-link" type="button" onClick={() => go("/rules")}>
                Read the rules
              </button>
            </div>
          </section>
        </>
      )}
    </>
  );
}

function BookingsPage({ me, go }) {
  const [bookings, setBookings] = useState([]);
  const [bookingError, setBookingError] = useState("");
  const [loaded, setLoaded] = useState(false);

  function loadBookings() {
    return getBookings()
      .then((data) => {
        setBookings(data.bookings);
        setBookingError("");
        setLoaded(true);
      })
      .catch((error) => {
        setBookingError(error.message);
        setLoaded(true);
      });
  }

  useEffect(() => {
    if (!me.member_name) {
      setBookings([]);
      setLoaded(false);
      return;
    }
    setLoaded(false);
    loadBookings();
  }, [me.member_id, me.member_name]);

  if (!me.member_name) {
    return <NeedProfile />;
  }

  return (
    <section className="panel">
      <h2>My bookings</h2>
      <p>{me.member_name}, these are your upcoming sessions. You can cancel any of them.</p>
      {bookingError ? <p className="error">{bookingError}</p> : null}
      {!loaded ? <p>Loading bookings…</p> : null}
      {loaded && !bookingError && bookings.length ? (
        <div className="booking-list">
          {bookings.map((booking) => (
            <div className="booking-row" key={booking.id}>
              <button
                className="booking-open"
                type="button"
                onClick={() => go(`/book/${booking.item_id}/${booking.day}`)}
              >
                <strong>{booking.item_name}</strong>
                <span>{booking.day_label}</span>
                <span>{booking.time_label}</span>
              </button>
              <button
                className="secondary"
                type="button"
                onClick={async () => {
                  setBookingError("");
                  try {
                    await cancelBooking(booking.id);
                    await loadBookings();
                  } catch (error) {
                    setBookingError(error.message);
                  }
                }}
              >
                Cancel
              </button>
            </div>
          ))}
        </div>
      ) : null}
      {loaded && !bookingError && !bookings.length ? <p>You have no upcoming bookings.</p> : null}
    </section>
  );
}

function AvailabilityPage({ me, go }) {
  const [day, setDay] = useState("");
  const [page, setPage] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!me.member_name) return;
    setError("");
    getAvailability(day)
      .then((data) => {
        setPage(data);
        if (!day) setDay(data.day);
      })
      .catch((err) => setError(err.message));
  }, [day, me.member_name]);

  if (!me.member_name) {
    return <NeedProfile />;
  }
  if (error) {
    return <section className="panel error">{error}</section>;
  }
  if (!page) {
    return <section className="panel">Loading availability…</section>;
  }

  return (
    <section className="panel">
      <h2>Availability</h2>
      <p>See who has each session on {page.day_label}. Open times can still be booked from Home.</p>
      <div className="day-pills">
        {page.days.map((entry) => (
          <button
            key={entry.iso}
            type="button"
            className={entry.iso === page.day ? "active" : ""}
            onClick={() => setDay(entry.iso)}
          >
            {entry.label}
          </button>
        ))}
      </div>
      {page.items.map((item) => (
        <div className="availability-item" key={item.id}>
          <div className="availability-head">
            <h2>{item.name}</h2>
            <button className="text-link" type="button" onClick={() => go(`/book/${item.id}/${page.day}`)}>
              Book this item
            </button>
          </div>
          <div className="slots">
            {item.slots.map((slot) => (
              <div
                className={`slot ${slot.state}${slot.high_demand ? " high-demand" : ""}`}
                key={`${item.id}-${slot.start}`}
              >
                <div className="slot-copy">
                  <div className="slot-title">
                    <strong>{slot.label}</strong>
                    {slot.high_demand ? <span className="demand">High demand</span> : null}
                  </div>
                  <span>{slot.detail}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </section>
  );
}

function RulesPage() {
  return (
    <section className="panel rules">
      <h2>Rules</h2>
      <p>These are the booking rules for LonsdaleHQ.</p>
      <h3>Sessions</h3>
      <p>The day runs from 6:00 AM to midnight. PlayStation and Comfy corner sessions are 2 hours. Peloton bike and treadmill sessions are 1 hour.</p>
      <h3>Who can book</h3>
      <p>Only one person can use an item at a time. You can cancel your own booking at any time.</p>
      <h3>When you can book</h3>
      <p>A session can be booked only if it starts at least 2 hours from now. You can book today and the next 7 days.</p>
      <h3>Daily limit</h3>
      <p>You may book 2 sessions of the same item on the same day. Those 2 sessions cannot be back to back.</p>
      <h3>High demand</h3>
      <p>
        A blue High demand label marks PlayStation on Friday from 6:00 PM to midnight. If you book a
        high-demand hour, you cannot book PlayStation again that day. If you already booked
        PlayStation that Friday, you cannot also book a high-demand hour.
      </p>
    </section>
  );
}

function CalendarPage({ itemId, me, go }) {
  const [calendar, setCalendar] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!me.member_name) return;
    getCalendar(itemId)
      .then(setCalendar)
      .catch((err) => setError(err.message));
  }, [itemId, me.member_name]);

  if (!me.member_name) {
    return <NeedProfile />;
  }
  if (error) {
    return <section className="panel error">{error}</section>;
  }
  if (!calendar) {
    return <section className="panel">Loading calendar…</section>;
  }

  return (
    <section className="panel">
      <h2>{calendar.item.name}</h2>
      <p>
        {me.member_name}, pick a day for {calendar.item.name}.
      </p>
      <p>You can book today through {calendar.last_day_label}.</p>
      {calendar.months.map((month) => (
        <div key={month.title}>
          <h2>{month.title}</h2>
          <div className="calendar">
            {calendar.weekdays.map((weekday) => (
              <div className="weekday" key={weekday}>
                {weekday}
              </div>
            ))}
            {month.cells.map((cell, index) =>
              cell.day ? (
                cell.open ? (
                  <button
                    key={cell.iso}
                    className="day open"
                    type="button"
                    onClick={() => go(`/book/${itemId}/${cell.iso}`)}
                  >
                    {cell.day}
                  </button>
                ) : (
                  <span className="day closed" key={`${month.title}-${cell.day}`}>
                    {cell.day}
                  </span>
                )
              ) : (
                <span className="day empty" key={`${month.title}-empty-${index}`} />
              ),
            )}
          </div>
        </div>
      ))}
      <button className="text-link" type="button" onClick={() => go("/")}>
        Back to home
      </button>
    </section>
  );
}

function DayPage({ itemId, day, me, go }) {
  const [page, setPage] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load() {
    const data = await getDay(itemId, day);
    setPage(data);
  }

  useEffect(() => {
    if (!me.member_name) return;
    setMessage("");
    setError("");
    load().catch((err) => setError(err.message));
  }, [itemId, day, me.member_name]);

  if (!me.member_name) {
    return <NeedProfile />;
  }
  if (error) {
    return <section className="panel error">{error}</section>;
  }
  if (!page) {
    return <section className="panel">Loading times…</section>;
  }

  return (
    <section className="panel">
      <h2>{page.item.name}</h2>
      <p>
        {me.member_name}, {page.item.name} on {page.day_label}.
      </p>
      {message ? <p className="error">{message}</p> : null}
      <p>
        Each session is {page.session_hours === 1 ? "1 hour" : "2 hours"}. A session must
        start at least 2 hours from now. You can book 2 sessions of this item today, and
        they cannot be back to back.
      </p>
      <details className="info">
        <summary>What does high demand mean?</summary>
        <p>
          A blue High demand label marks a busy hour, such as PlayStation on Friday night
          from 6:00 PM to midnight. If you book a high-demand hour, you cannot book that
          same item again on the same day.
        </p>
      </details>
      <div className="slots">
        {page.slots.map((slot) => (
          <div
            className={`slot ${slot.state}${slot.high_demand ? " high-demand" : ""}`}
            key={slot.start}
          >
            <div className="slot-copy">
              <div className="slot-title">
                <strong>{slot.label}</strong>
                {slot.high_demand ? <span className="demand">High demand</span> : null}
              </div>
              <span>{slot.detail}</span>
            </div>
            {slot.state === "free" ? (
              <button
                className="primary"
                type="button"
                onClick={async () => {
                  setMessage("");
                  try {
                    await bookSession(itemId, day, slot.start);
                    await load();
                  } catch (err) {
                    setMessage(err.message);
                    await load();
                  }
                }}
              >
                Book
              </button>
            ) : null}
            {slot.can_cancel ? (
              <button
                className="secondary"
                type="button"
                onClick={async () => {
                  setMessage("");
                  try {
                    await cancelBooking(slot.reservation_id);
                    await load();
                  } catch (err) {
                    setMessage(err.message);
                  }
                }}
              >
                Cancel
              </button>
            ) : null}
          </div>
        ))}
      </div>
      <button className="text-link" type="button" onClick={() => go(`/book/${itemId}`)}>
        Back to the calendar
      </button>
    </section>
  );
}
