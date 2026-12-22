# Working rules

Same Sun: a static, non-commercial watercolor latitude explorer that runs fully in the browser. Read PLAN.md first.

- Work one phase at a time and commit at each working step.
- Look at your work. After any visual change, take a screenshot and compare it side by side with the matching image in `design/` before calling it done.
- Never invent a fact, photo credit or data value. If data is missing, say so in the interface.
- All logic in `packages/core` has unit tests. Shaders are judged by screenshot.
- Read the current official documentation before writing each API adapter.
- This repo is public. No keys, personal details, datasets or cached photos in git. Follow the public repo rules in section 6.
- Do not push, deploy or make the repo public without asking.
- The app must run fully in the browser. Never make it depend on the Node server.
- When a feature ships, add its entry to `CHAPTERS` in `apps/web/src/ui/Made.tsx` ("How this was made"). Only facts the commits and docs can back up.
- Make small choices yourself and record them in `DECISIONS.md`. Ask before changing the stack, the art direction or a phase's scope.
- Units: Fahrenheit and miles by default, with a metric switch.
- Avoid em-dashes and generic AI phrasing in interface and report text.
