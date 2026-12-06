<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/logo-dark.png">
  <img src=".github/assets/logo-light.png" alt="TDoTask" width="360">
</picture>

**Plan your day, week, month.** A personal, offline task planner for desktop and web.

<img src=".github/assets/webapp.png" alt="TDoTask daily view" width="900">

</div>

## Features

- **Daily view**: tasks by time slot, with priority, status, duration and notes; Top 3 priorities; important dates
- **Weekly and monthly views**: browse any week, month or year; copy a task, a whole week or a whole month
- **Export / import**: Excel (.xlsx) or text (.txt) backups by day, week, month or everything; safe import with preview
- **Settings**: English, Tiếng Việt, 中文, 日本語; 12h/24h time; animated seasonal themes
- **Analytics**: completion rate, task distribution, daily productivity, activity heatmap, streak, upcoming tasks
- **Live header**: clock and a countdown to your next task
- **Auto status**: a task moves to *In Progress* when its time arrives
- **Reminders**: notifications before a task (you choose how many minutes) and when it starts
- **Dark / light theme**

The web version stores data in the browser (`localStorage`). There is no account or server.

## Tech

React 19 · TypeScript · Vite · Tailwind CSS v4 · React Router · Recharts · ExcelJS

## Run locally

```bash
npm install
npm run dev      # http://localhost:8443
npm run build    # output in dist/
```

## Deploy

`npm run build` produces a static site in `dist/`. Any static host works; route every path to `index.html` (client-side routing), otherwise refreshing `/daily` or `/week` returns 404.

## License

[MIT](LICENSE) © Khang Luong
