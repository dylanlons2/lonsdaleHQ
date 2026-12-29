import { useEffect, useState } from "react";
import {
  bookSession,
  cancelBooking,
  chooseProfile,
  getBookings,
  getCalendar,
  getDay,
  getMe,
  login,
  logout,
  setupPassword,
} from "./api.js";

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
  if (parts[0] === "book" && parts[1] && parts[2]) {
    return { name: "day", itemId: Number(parts[1]), day: parts[2] };
  }
  if (parts[0] === "book" && parts[1]) {
    return { name: "calendar", itemId: Number(parts[1]) };
  }
  return { name: "home" };
}

export default function App() {
  const [path, go] = usePath();
  const route = parseRoute(path);
  const [me, setMe] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  async function refreshMe() {
    const next = await getMe();
    setMe(next);
    return next;
  }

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

  function openItem(itemId) {
    if (!me.logged_in) {
      go("/login");
      return;
    }
    if (!me.member_name) {
      go("/");
      return;
    }
    go(`/book/${itemId}`);
  }

  return (
    <div className="app">
      <header className="site-header">
        <button className="brand" type="button" onClick={() => go("/")}>
          LonsdaleHQ
        </button>
        <nav className="nav">
          <button
            type="button"
            className={route.name === "home" ? "active" : ""}
            onClick={() => go("/")}
          >
            Home
          </button>
          {me.items.map((item) => (
            <button
              key={item.id}
              type="button"
              className={route.itemId === item.id ? "active" : ""}
              onClick={() => openItem(item.id)}
            >
              {item.name}
            </button>
          ))}
        </nav>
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
  if (route.name === "login" || !me.logged_in) {
    if (route.name === "home" && !me.logged_in && !me.needs_setup) {
      return <HomePage me={me} go={go} />;
    }
    if (!me.logged_in) {
      return me.needs_setup ? (
        <SetupPage afterAuth={afterAuth} />
      ) : (
        <LoginPage afterAuth={afterAuth} />
      );
    }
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

function HomePage({ me, go }) {
  const [bookings, setBookings] = useState([]);
  const [bookingError, setBookingError] = useState("");

  function loadBookings() {
    return getBookings()
      .then((data) => setBookings(data.bookings))
      .catch(() => setBookings([]));
  }

  useEffect(() => {
    if (!me.member_name) {
      setBookings([]);
      return;
    }
    setBookingError("");
    loadBookings();
  }, [me.member_id, me.member_name]);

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
        <section className="start">
          <h2>Choose your profile</h2>
          <p>Use the profile menu in the top right to see your options and bookings.</p>
        </section>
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
            <h2>Your bookings</h2>
            {bookingError ? <p className="error">{bookingError}</p> : null}
            {bookings.length ? (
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
            ) : (
              <p>You have no bookings yet.</p>
            )}
          </section>
        </>
      )}
    </>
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
    return (
      <section className="start">
        <h2>Choose your profile</h2>
        <p>Use the profile menu in the top right to see your options and bookings.</p>
      </section>
    );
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
    return (
      <section className="start">
        <h2>Choose your profile</h2>
        <p>Use the profile menu in the top right to see your options and bookings.</p>
      </section>
    );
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
