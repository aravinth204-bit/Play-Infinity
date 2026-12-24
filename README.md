# Modern Music Player Web App 🎵

Welcome to the Modern Music Player project! This application is designed with a premium, sleek aesthetic and uses YouTube to power real-time song searches and playback. 

## Features
- **YouTube Powered**: Search any song from YouTube and get instant audio playback right in the browser.
- **Micro-Animations**: Uses dynamic scaling and tailwind styles to create a fluid navigation experience.
- **Glassmorphism UI**: Beautiful light-pink background with softly saturated controls reflecting modern design trends.
- **Serverless functions**: Powered by a Vercel function to search YouTube without spinning up an extra VPS.

## Running Locally

To run the project locally on your machine, just go into the frontend directory, install dependencies and start the dev server:

```sh
cd frontend
npm install
npm run dev
```

Visit the displayed `localhost` URL in your browser to start searching and listening!

## Deployment to Vercel

1. Push this repository to GitHub.
2. In [Vercel](https://vercel.com/), choose **Add New > Project** and import the repository.
3. Set **Root Directory** to `frontend`. The build settings come from `vercel.json`.
4. Click **Deploy**. Every later push to `main` deploys again.

The search function is in `frontend/api/search.js`.
