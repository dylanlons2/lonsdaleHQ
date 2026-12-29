async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Something went wrong.");
  }
  return data;
}

export function getMe() {
  return request("/api/me");
}

export function setupPassword(password) {
  return request("/api/setup", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

export function login(password) {
  return request("/api/login", {
    method: "POST",
    body: JSON.stringify({ password }),
  });
}

export function logout() {
  return request("/api/logout", { method: "POST", body: "{}" });
}

export function chooseProfile(memberId) {
  return request("/api/profile", {
    method: "POST",
    body: JSON.stringify({ member_id: memberId }),
  });
}

export function getBookings() {
  return request("/api/bookings");
}

export function getAvailability(day) {
  const query = day ? `?day=${encodeURIComponent(day)}` : "";
  return request(`/api/availability${query}`);
}

export function getCalendar(itemId) {
  return request(`/api/calendar?item_id=${itemId}`);
}

export function getDay(itemId, day) {
  return request(`/api/day?item_id=${itemId}&day=${day}`);
}

export function bookSession(itemId, day, startTime) {
  return request("/api/book", {
    method: "POST",
    body: JSON.stringify({
      item_id: itemId,
      day,
      start_time: startTime,
    }),
  });
}

export function cancelBooking(reservationId) {
  return request("/api/cancel", {
    method: "POST",
    body: JSON.stringify({ reservation_id: reservationId }),
  });
}
