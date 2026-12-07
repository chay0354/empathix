# Empathix — demo

<div dir="rtl">

## בקצרה (עברית)

דמו של Empathix: מנהל מנהל שיחה קולית של 5–7 דקות עם עובד מדומה, ואחריה מאמן AI נותן משוב בקול ובכתב, דוח להדפסה, תמלול ואתגר לניסיון חוזר. עברית, אנגלית וצרפתית.

**פרויקט אחד** בתיקייה `FRONT` (Next.js): האתר — המסכים, השיחה בדפדפן, הדוח, האזור האישי ומסך האדמין — וגם השרת (`FRONT/server`, בכתובות `/api/*`), שמחזיק את מפתח OpenAI, בונה את ההנחיות לעובד ולמאמן ומחזיר משוב וקול. רץ על פורט 3000, ובוורסל זה פרויקט אחד.

**הרצה:**
1. להתקין Node.js 20 ומעלה.
2. בתיקייה הראשית: `npm run setup`
3. להעתיק `FRONT/.env.example` ל-`FRONT/.env.local` ולהכניס `OPENAI_API_KEY` (בלי מפתח זה רץ במצב הדגמה).
4. `npm run dev` ולפתוח http://localhost:3000

**ל-Cursor:** הקובץ `AGENTS.md` מסביר את כל הקוד, המבנה, ההרצה והכללים, והתיקייה `.cursor/rules` נטענת אוטומטית.

</div>

## Quick start (English)

```bash
npm run setup                          # install FRONT (site + API)
cp FRONT/.env.example FRONT/.env.local # add OPENAI_API_KEY (empty = mock mode)
npm run dev                            # site + API on :3000
```

Open http://localhost:3000 · API health: http://localhost:3000/api/health

| Command (root) | What it does |
| --- | --- |
| `npm run setup` | Installs dependencies (FRONT) |
| `npm run dev` | Runs the site + API with hot reload |
| `npm run build` | Production build |
| `npm start` | Runs the production build |
| `npm run typecheck` | TypeScript check |

Full guide (architecture, file map, env vars, deploy, product rules): **[AGENTS.md](AGENTS.md)**.
Acceptance scenarios: **[docs/TEST_PLAN.md](docs/TEST_PLAN.md)**.
