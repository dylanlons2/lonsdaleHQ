# LonsdaleHQ

A small family booking site. The screens are a React app. Python still checks each person's password, applies the booking rules, and saves bookings in SQLite.

## Run it locally

1. Open a terminal in this folder.
2. Build the React screens, the first time and after any screen change:

```bash
cd frontend
npm install
npm run build
cd ..
```

3. Start the site:

```bash
.venv/bin/python app.py
```

4. Open `http://127.0.0.1:5000` in a browser.
5. The first time someone opens their name, they make their own password.
6. Later logins, and switching to another name, ask for that person's password.
7. The logged-out welcome page shows the LonsdaleHQ name, a short note about the shared items, and a Log in button.
8. Use the name menu in the top right to switch accounts. The other person has to enter their password.
9. Use Dark mode in the top right if you want a darker screen. The site remembers that choice. Dark mode keeps the British racing green buttons.
10. The top row has Home, My bookings, Availability, and Rules.
11. On Home, open an item card. Then pick a day and book a time. PlayStation and Comfy corner sessions are 2 hours. Peloton bike and treadmill sessions are 1 hour.
12. My bookings lists your upcoming sessions. Other sessions opens that day's booking page, or you can cancel the booking there.
13. Availability has a calendar on the left, item checkboxes under it, and that item's times on the right. Taken times show who booked them. The artwork fills the whole page behind it.
14. Rules explains high demand and the other booking rules. A blue High demand label means that hour is busy. Booking it means you cannot book that same item again that day.
15. Stop the site with Ctrl+C.

## Run it on the Raspberry Pi

The Pi only needs Python. The screens are already built in `frontend/dist`.

1. Copy this folder to the Pi, including `reservations.db` and `.flask_secret`. Do not copy `frontend/node_modules` or `.venv`.
2. SSH into the Pi and open the folder.
3. Install and start the site:

```bash
bash pi/install.sh
```

4. On the Pi, run `hostname -I` and open `http://THAT-ADDRESS:5000` from a phone or computer on the same Wi-Fi.
5. The site starts again if the Pi reboots.
6. To watch it, run `sudo systemctl status lonsdalehq`. To stop it, run `sudo systemctl stop lonsdalehq`.

This is for the home network. Do not forward port 5000 to the internet.

## What the files do

- `app.py` starts the site, checks each person's password, applies the booking rules, and serves the React app.
- `requirements.txt` lists Flask, the Python package the site uses.
- `schema.sql` creates the database tables.
- `seed.sql` adds Dylan, Harry, Mark, Rachel, Ella, and the four items.
- `reservations.db` is the SQLite database. It is created the first time the site starts.
- `frontend/` is the React app: login, homepage, bookings, availability, rules, calendar, and day times.
- `frontend/dist/` is the built React app that the browser opens.
- `frontend/public/background.jpg` is the family photo on the logged-out welcome page. The logged-in Home page uses `frontend/public/photos/home-logged-in.jpg` as the whole page background. My bookings, Availability, and Rules use topographic artwork from `frontend/public/photos/` as the whole page background. You can replace those files later with other pictures of the same names.
- `frontend/public/fonts/` holds the Plus Jakarta Sans font files used by the screens.
- `.venv` is the private Python environment for this project.
- `pi/install.sh` installs the site on the Raspberry Pi and starts it on the home network.

The real passwords are not stored. The database keeps only a scrambled form of each person's password.
