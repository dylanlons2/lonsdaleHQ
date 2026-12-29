import { useEffect, useState } from "react";
import {
  bookSession,
  cancelBooking,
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
const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const ITEM_LOGOS = {
  PlayStation: "/logos/logo-playstation.png",
  "Peloton treadmill": "/logos/logo-treadmill.png",
  "Peloton bike": "/logos/logo-bike.png",
  "Comfy corner": "/logos/logo-couch.png",
};

function shownPage(route, me) {
  if (route.name === "rules") return "rules";
  if (route.name === "login" || route.name === "setup" || (!me.logged_in && route.name !== "home")) {
    return "login";
  }
  return route.name;
}

function pageArtwork(pageName) {
  if (pageName === "bookings") return "/photos/topo-bookings.jpg";
  if (pageName === "rules") return "/photos/topo-rules.jpg";
  if (pageName === "availability") return "/photos/topo-availability.jpg";
  return "";
}

function homeArtwork(pageName, loggedIn) {
  if (pageName !== "home" || !loggedIn) return "";
  return "/photos/home-logged-in.jpg";
}

function monthsForDays(days) {
  if (!days.length) return [];
  const open = new Set(days.map((day) => day.iso));
  const start = new Date(`${days[0].iso}T00:00:00`);
  const end = new Date(`${days[days.length - 1].iso}T00:00:00`);
  const months = [];
  let year = start.getFullYear();
  let month = start.getMonth();
  while (year < end.getFullYear() || (year === end.getFullYear() && month <= end.getMonth())) {
    const firstWeekday = (new Date(year, month, 1).getDay() + 6) % 7;
    const count = new Date(year, month + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < firstWeekday; i += 1) cells.push(null);
    for (let day = 1; day <= count; day += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      cells.push({ day, iso, open: open.has(iso) });
    }
    months.push({
      title: new Date(year, month, 1).toLocaleString("en-US", { month: "long", year: "numeric" }),
      cells,
    });
    month += 1;
    if (month === 12) {
      month = 0;
      year += 1;
    }
  }
  return months;
}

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
  const [pendingMemberId, setPendingMemberId] = useState(null);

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
    setPendingMemberId(null);
    await refreshMe();
    go("/");
  }

  function startAccount(memberId) {
    setPendingMemberId(memberId || null);
    setMenuOpen(false);
    go("/login");
  }

  function openNav(item) {
    if (item.name !== "home" && item.name !== "rules" && !me.logged_in) {
      startAccount(null);
      return;
    }
    go(item.path);
  }

  const pageName = shownPage(route, me);
  const artwork = pageArtwork(pageName) || homeArtwork(pageName, me.logged_in);
  const showFamilyPhoto = pageName === "home" && !me.logged_in;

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
                        onClick={() => {
                          if (member.id === me.member_id) {
                            setMenuOpen(false);
                            return;
                          }
                          startAccount(member.id);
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
              <button className="login-link" type="button" onClick={() => startAccount(null)}>
                Log in
              </button>
            )}
          </div>
        </div>
      </header>

      <div
        className={
          artwork
            ? `stage stage-art stage-${pageName}`
            : showFamilyPhoto
              ? "stage"
              : "stage stage-plain"
        }
        style={artwork ? { backgroundImage: `url("${artwork}")` } : undefined}
      >
        {showFamilyPhoto ? (
          <aside className="photo" aria-hidden="true">
            <img src="/background.jpg?v=family" alt="" />
          </aside>
        ) : null}
        <main className={pageName === "availability" ? "wide" : ""}>
          <Page
            route={route}
            me={me}
            go={go}
            refreshMe={refreshMe}
            afterAuth={afterAuth}
            pendingMemberId={pendingMemberId}
            startAccount={startAccount}
          />
        </main>
      </div>
    </div>
  );
}

function Page({ route, me, go, refreshMe, afterAuth, pendingMemberId, startAccount }) {
  if (route.name === "rules") {
    return <RulesPage />;
  }
  if (route.name === "login" || route.name === "setup" || (!me.logged_in && route.name !== "home")) {
    return (
      <LoginPage
        me={me}
        pendingMemberId={pendingMemberId}
        afterAuth={afterAuth}
        startAccount={startAccount}
      />
    );
  }
  if (!me.logged_in && route.name === "home") {
    return <HomePage me={me} go={go} startAccount={startAccount} />;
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
  return <HomePage me={me} go={go} refreshMe={refreshMe} startAccount={startAccount} />;
}

function LoginPage({ me, pendingMemberId, afterAuth, startAccount }) {
  const selected = me.members.find((member) => member.id === pendingMemberId) || null;
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setPassword("");
    setConfirm("");
    setError("");
  }, [pendingMemberId]);

  async function onSubmit(event) {
    event.preventDefault();
    if (!selected) return;
    setError("");
    try {
      if (selected.needs_password) {
        await setupPassword(selected.id, password, confirm);
      } else {
        await login(selected.id, password);
      }
      await afterAuth();
    } catch (err) {
      setError(err.message);
    }
  }

  if (!selected) {
    return (
      <section className="panel">
        <h2>Choose your name</h2>
        <p>Each person uses their own password. The first time you open an account, you make that password.</p>
        <div className="name-grid">
          {me.members.map((member) => (
            <button
              key={member.id}
              className="option-card"
              type="button"
              onClick={() => startAccount(member.id)}
            >
              <span>{member.name}</span>
              <small>{member.needs_password ? "Make a password" : "Enter password"}</small>
            </button>
          ))}
        </div>
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>{selected.needs_password ? `Make ${selected.name}'s password` : `Log in as ${selected.name}`}</h2>
      <p>
        {selected.needs_password
          ? "This password is only for this account. Use at least 8 characters."
          : "Enter this account's password to continue."}
      </p>
      {error ? <p className="error">{error}</p> : null}
      <form onSubmit={onSubmit}>
        <label htmlFor="password">Password</label>
        <input
          id="password"
          type="password"
          autoComplete={selected.needs_password ? "new-password" : "current-password"}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          required
        />
        {selected.needs_password ? (
          <>
            <label htmlFor="confirm">Confirm password</label>
            <input
              id="confirm"
              type="password"
              autoComplete="new-password"
              value={confirm}
              onChange={(event) => setConfirm(event.target.value)}
              required
            />
          </>
        ) : null}
        <div className="home-links">
          <button className="primary" type="submit">
            {selected.needs_password ? "Save password" : "Enter"}
          </button>
          <button className="secondary" type="button" onClick={() => startAccount(null)}>
            Choose a different name
          </button>
        </div>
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

function HomePage({ me, go, startAccount }) {
  if (!me.logged_in) {
    return (
      <section className="landing-panel">
        <p className="landing-brand">LonsdaleHQ</p>
        <h2>Welcome</h2>
        <p>
          This is the family booking site for the PlayStation, Peloton bike, Peloton
          treadmill, and Comfy corner.
        </p>
        <p>Choose your name to log in. The first time, you make your own password.</p>
        <button className="primary" type="button" onClick={() => startAccount(null)}>
          Log in
        </button>
      </section>
    );
  }

  return (
    <>
      <section className="welcome">
        <p className="landing-brand">LonsdaleHQ</p>
        {me.member_name ? (
          <h2>Welcome, {me.member_name}</h2>
        ) : (
          <h2>Welcome</h2>
        )}
      </section>

      {!me.member_name ? (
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
              <div className="booking-actions">
                <button
                  className="secondary"
                  type="button"
                  onClick={() => go(`/book/${booking.item_id}/${booking.day}`)}
                >
                  Other sessions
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
  const [itemId, setItemId] = useState(null);
  const [bookedOnly, setBookedOnly] = useState(false);
  const [page, setPage] = useState(null);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function load(nextDay) {
    const data = await getAvailability(nextDay || undefined);
    setPage(data);
    if (!nextDay) setDay(data.day);
    setItemId((current) => current || data.items[0]?.id || null);
    return data;
  }

  async function refreshAvailability(nextDay) {
    const chosen = nextDay ?? day;
    try {
      await load(chosen);
    } catch (err) {
      setMessage(err.message);
    }
  }

  useEffect(() => {
    if (!me.member_name) return;
    setMessage("");
    setError("");
    load(day).catch((err) => setError(err.message));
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

  const item = page.items.find((entry) => entry.id === itemId) || page.items[0];
  if (!item) {
    return <section className="panel">No items are available.</section>;
  }
  const slots = bookedOnly
    ? item.slots.filter((slot) => slot.state === "taken")
    : item.slots;
  const months = monthsForDays(page.days);

  return (
    <div className="availability-layout">
      <aside className="availability-side">
        <section className="panel compact">
          <h2>Day</h2>
          {months.map((month) => (
            <div key={month.title}>
              <p className="month-title">{month.title}</p>
              <div className="calendar mini">
                {WEEKDAYS.map((weekday) => (
                  <div className="weekday" key={weekday}>
                    {weekday}
                  </div>
                ))}
                {month.cells.map((cell, index) =>
                  cell ? (
                    cell.open ? (
                      <button
                        key={cell.iso}
                        className={cell.iso === page.day ? "day open selected" : "day open"}
                        type="button"
                        onClick={() => setDay(cell.iso)}
                      >
                        {cell.day}
                      </button>
                    ) : (
                      <span className="day closed" key={cell.iso}>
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
        </section>
        <section className="panel compact">
          <h2>Item</h2>
          <div className="item-checks">
            {page.items.map((entry) => (
              <label className={entry.id === item.id ? "item-check active" : "item-check"} key={entry.id}>
                <input
                  type="checkbox"
                  checked={entry.id === item.id}
                  onChange={() => setItemId(entry.id)}
                />
                <img src={ITEM_LOGOS[entry.name]} alt="" />
                <span>{entry.name}</span>
              </label>
            ))}
          </div>
          <label className="booked-only">
            <input
              type="checkbox"
              checked={bookedOnly}
              onChange={(event) => setBookedOnly(event.target.checked)}
            />
            Show booked times only
          </label>
        </section>
      </aside>
      <section className="panel">
        <h2>{item.name}</h2>
        <p>
          {page.day_label}. Open times can be booked here until they start. Taken times show who
          has them.
        </p>
        {message ? <p className="error">{message}</p> : null}
        <div className="slots">
          {slots.length ? (
            slots.map((slot) => (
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
                        await bookSession(item.id, page.day, slot.start);
                        await refreshAvailability(page.day);
                      } catch (err) {
                        setMessage(err.message);
                        await refreshAvailability(page.day);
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
                        await refreshAvailability(page.day);
                      } catch (err) {
                        setMessage(err.message);
                        await refreshAvailability(page.day);
                      }
                    }}
                  >
                    Cancel
                  </button>
                ) : null}
              </div>
            ))
          ) : (
            <p>
              {bookedOnly
                ? "No booked times for this item on this day."
                : "No sessions to show for this item on this day."}
            </p>
          )}
        </div>
        <button className="text-link" type="button" onClick={() => go(`/book/${item.id}/${page.day}`)}>
          Open the booking page
        </button>
      </section>
    </div>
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
      <p>Each person has their own password. Only one person can use an item at a time. You can cancel your own booking at any time. Switching to someone else's account needs their password.</p>
      <h3>When you can book</h3>
      <p>You can book today and the next 7 days. A session can be booked until it starts.</p>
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
        Each session is {page.session_hours === 1 ? "1 hour" : "2 hours"}. You can book a
        session until it starts. You can book 2 sessions of this item today, and they
        cannot be back to back.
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
