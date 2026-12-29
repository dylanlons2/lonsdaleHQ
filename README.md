# LonsdaleHQ

A small family booking site. The screens are a React app. Python still checks the family password, applies the booking rules, and saves bookings in SQLite.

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
5. The first visit asks you to set the family password once.
6. Later visits ask for that same password.
7. The homepage says log in to get started.
8. After login, choose your profile in the top right.
9. Use the logos on the left, or the homepage cards, to open an item. Then pick a day and book a time. PlayStation and Comfy corner sessions are 2 hours. Peloton bike and treadmill sessions are 1 hour.
10. On the homepage, open a booking from Your bookings to see that day, or cancel it there.
11. A blue High demand label means that hour is busy. Booking it means you cannot book that same item again that day.
12. Stop the site with Ctrl+C.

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

- `app.py` starts the site, checks the family password, applies the booking rules, and serves the React app.
- `requirements.txt` lists Flask, the Python package the site uses.
- `schema.sql` creates the database tables.
- `seed.sql` adds Dylan, Harry, Mark, Rachel, Ella, and the four items.
- `reservations.db` is the SQLite database. It is created the first time the site starts.
- `frontend/` is the React app: login, homepage, calendar, and day times.
- `frontend/dist/` is the built React app that the browser opens.
- `frontend/public/background.jpg` is the family photo beside the booking screens. You can replace this file later with another photo of the same name.
- `frontend/public/fonts/` holds the Plus Jakarta Sans font files used by the screens.
- `.venv` is the private Python environment for this project.
- `pi/install.sh` installs the site on the Raspberry Pi and starts it on the home network.

The real password is not stored. The database keeps only a scrambled form of it.
