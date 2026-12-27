# Sweet Drift Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** משחק מרוץ ממתקים תלת־ממדי בדפדפן, מפורסם ב־GitHub Pages.

**Architecture:** כל חוקי המשחק ב־`js/logic/` כקוד טהור בלי Three.js, כדי שאפשר להריץ מרוץ שלם ב־node. `js/render/` מצייר את מצב המרוץ, ו־`js/main.js` מחבר ביניהם ומנהל מסכים.

**Tech Stack:** JavaScript ES modules, Three.js (בתוך `vendor/`), Web Audio, `node --test`. בלי build.

**Spec:** `docs/superpowers/specs/2026-12-27-sweet-drift-design.md`

## Global Constraints
- משחק מקורי, בלי שום דבר מ־Sugar Rush.
- ממשק בעברית RTL, שם המשחק באנגלית.
- בלי קבצי נכסים. הכול נוצר בקוד.
- 3 הקפות, 5 מתחרים. 60fps במחשב, 30 בטלפון.

## Review Focus
- קישור שיתוף פגום או ערוך ביד: מתעלמים ממנו והמשחק עולה.
- נתונים פגומים ב־localStorage או אחסון חסום: מכונית ברירת מחדל.
- לשונית שחוזרת מהרקע (dt ענק): המכונית לא עוברת דרך המסלול.
- נסיעה לאחור על קו הזינוק: לא נספרת הקפה.
- דפדפן בלי WebGL: הודעה בעברית במקום מסך ריק.

### Task 1: לוגיקה
**Files:** `js/logic/{parts,track,car,race,share}.js`, `tests/logic.test.js`
**Interfaces (Produces):**
- `parts.js`: `BODIES, WHEELS, TOPPERS, COLORS, DEFAULT_CAR, sanitizeCar(obj)->car, statsFor(car)->{maxSpeed,accel,grip}`
- `track.js`: `createTrack()->{samples,length,halfWidth}`, `project(track,x,z,hint)->{idx,lateral}`
- `car.js`: `createCar(track,dist,lane,stats)->state`, `stepCar(state,input,track,dt)`
- `race.js`: `createRace(track,entrants)->race`, `stepRace(race,playerInput,dt)->events[]`, `standings(race)->cars[]`
- `share.js`: `encodeShare(car,timeMs)->string`, `decodeShare(hash)->{car,timeMs}|null`
- [ ] בדיקות: איזון חלקים, קידוד הלוך־חזור, קלט פגום, dt ענק, נסיעה לאחור, מרוץ מחשב שלם שמסתיים אחרי 3 הקפות
- [ ] מימוש, `node --test` עובר, commit

### Task 2: ציור
**Files:** `js/render/{materials,carModel,world,effects}.js`
**Produces:** `buildCar(car)->THREE.Group` (`userData.wheels`), `buildWorld(scene,track)->{update(t)}`, `createEffects(scene)->{emit(kind,pos),update(dt)}`
- [ ] מימוש, commit

### Task 3: משחק, ממשק וצליל
**Files:** `index.html, css/style.css, js/{main,ui,input,audio}.js`, `vendor/three/`
- [ ] מסכי פתיחה, מוסך, מרוץ, תוצאות; מגע ומקלדת; הודעת WebGL; commit

### Task 4: בדיקה ופרסום
- [ ] משחק בדפדפן הפנימי (מחשב וטלפון), בלי שגיאות בקונסול
- [ ] סקירת קוד של סוכן חדש
- [ ] מאגר ציבורי `sweet-drift` תחת `yontanbe`, הפעלת Pages, בדיקה שהקישור עולה
