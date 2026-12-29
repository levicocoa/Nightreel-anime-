# Nightreel

A dependency-free streaming interface demo with a dark, Mistral-inspired UI.

## Run locally

Open `index.html` in a browser, or serve the folder:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

## Features

- Responsive dark catalog with horizontal rows and a grid browse view
- Search by title, genre, or description
- Genre filters
- My List and Continue Watching saved in `localStorage`
- HTML5 video player modal
- Mobile navigation

## Demo content

Titles, descriptions, and poster artwork are original placeholders. The player uses sample videos from Google's public sample video bucket:

`https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/`

Replace the catalog entries in `app.js` with licensed titles and streams before publishing a real service.
