# The ER that never closes

A simulated emergency room, and a weekly contest to run it better. Three AI models and random guessing get the same patients and the same budget.
It is a simulation. No real hospital or patient is in it.

New here? Start with [one waiting room at 3 am](https://jlintelligence.net/er-wait-less/), and the same night on a schedule an AI wrote.

<!-- LIVE -->
## This week: A budget cut

One nurse fewer by day and one fewer by night, for 56 patients a day instead of 62. A new problem starts Monday, January 4.

**DeepSeek V4.1 Flash leads, 22 minutes better than random guessing.**

| Player | Wait score | After 5 ideas | Gave up | Very sick wait | Longest wait in a day | Ideas |
|---|--:|--:|--:|--:|--:|--:|
| DeepSeek V4.1 Flash | **36 min** | 41 min | 2.6% | 12 min | 3 h 00 | 11 |
| Inkling 2 Mini | **53 min** | 1 h 24 | 4.0% | 16 min | 3 h 40 | 11 |
| GLM-5.3-Flash | **56 min** | 1 h 24 | 4.6% | 17 min | 4 h 50 | 12 |
| Random guessing | **58 min** | 1 h 04 | 5.1% | 17 min | 5 h 33 | 11 |
| Typical random week | 1 h 05 | 1 h 17 |  |  |  | 12 |
| No changes | 1 h 24 |  | 7.6% | 29 min | 7 h 29 |  |

Lower is better, except for ideas. **Wait score** is the average wait, where anyone who gives up counts as four hours, or as their real wait if that was longer. **Gave up** is the share who left before a doctor saw them. **Very sick wait** is the average for levels 1 and 2. **Longest wait in a day** is an average over 200 days.

![Best wait score after each idea, for every player. The table above has the current numbers.](data/race.svg)

The dashed line is the middle of 60 separate weeks of random guessing on this problem, because one week can be lucky or unlucky.

### Latest ideas

The quote is the model's own reason. The line under it is what its plan really changed. Sometimes the two disagree.

- **GLM-5.3-Flash**, Wednesday 10:17 PM. “Move the 7pm doctor to the busy 11am shift, cutting the worst midday waits while keeping total costs unchanged.”<br>Move a doctor from 7 pm to 11 am. **Kept, 3.7 min better.**
- **Inkling 2 Mini**, Wednesday 9:19 PM. “Trim low-usage nurse shifts to fit the cut and move a doctor into the evening rush.”<br>Drop a nurse at 3 pm; drop a nurse at 7 pm; drop a nurse at 3 am; add a doctor at 7 pm. **Refused, 42.2 min worse.**
- **DeepSeek V4.1 Flash**, Wednesday 8:21 PM. “Move a doctor from low-volume late night to the 3 pm peak and rescue patients waiting 180 minutes.”<br>Move a doctor from 11 pm to 3 pm; anyone waiting 3 hours goes next. **Refused, 0.5 min worse.**
- **GLM-5.3-Flash**, Wednesday 7:23 PM. “Waits peak from 11 am onward, so shift one doctor from the 7 pm shift into the 11 am shift without changing total cost.”<br>Move a doctor from 7 pm to 11 am. **Refused, 6.6 min better, but not clearly.**
- **Inkling 2 Mini**, Wednesday 6:26 PM. “Trim one nurse in the day side &#40;7am&#41; and one at night &#40;3am, lowest demand&#41; to fit the budget cut while keeping doctor coverage and the sick-first bias that kept waits low.”<br>Drop a nurse at 7 am; drop a nurse at 3 am. **Refused, 13.6 min worse.**
- **DeepSeek V4.1 Flash**, Wednesday 5:44 PM. “Add a 120-minute rescue rule so long-waiting minor cases jump ahead, reducing abandonment and extreme waits without changing budget.”<br>Anyone waiting 2 hours goes next. **Refused, 0.5 min better, but not clearly.**

_Updated Wednesday, December 30 at 10:16 PM in Iowa (04:16 UTC). A turn is planned every hour._
<!-- /LIVE -->

## The ER

It has 14 rooms, 45 ward beds and about 62 patients a day. In an ordinary week six nurses work by day and four by night, with one to three doctors at a time. Each
week's problem changes something about that.

- **From real data:** when patients come, how sick they are, how long they need a room and how many need a bed come from the CDC's 2022 survey of American ERs. How many
  minutes each patient takes from a doctor comes from a study of 11 Canadian ERs.
- **Made up by us:** the hospital, its opening schedule, how many rooms a nurse can look after, and how long people wait before they give up.
- **Left out:** queues for lab tests and scans, and the income a hospital loses when it closes beds.

How an ordinary week here compares with the country. Waits count only patients who were seen, as in the survey:

| | This ER | United States, 2022 |
|---|--:|--:|
| Typical (median) wait | about 18 min | 16 min |
| Average wait | about 57 min | 38 min |
| Left before being seen | about 5.5% | 1.9% |

The typical wait is close. The long ones are worse here, because the opening schedule is deliberately simple and leaves the evening short. That is what the players try to fix.

## How the contest works

- Every Monday brings a new problem, such as a budget cut or a flu season.
- In each turn one model suggests a plan: who works when, how many ward beds are open, and who is called first.
- A referee tests the plan on days the model has not seen. It is kept only if it is clearly better, twice.
- Even then it is refused if, compared with the opening plan, the very sick (triage levels 1 and 2 of 5) wait more than 3 minutes longer on average, the day's longest wait grows by
  more than the margin of error, or more than 12 extra ward patients a year go to other hospitals.
- Level 3, sick but not very sick, has no limit of its own. A plan can win by calling minor cases first and making level 3 wait longer.
- Until Monday, January 4, even the most critical patients (level 1) may have to wait for a room. From then on they go straight in.
- Random guessing uses no AI. It never gets more turns than a model.
- A model sees its best plan so far, not its past ideas.

Before the contest began we rehearsed a full week of 56 ideas on three of the problems. No model clearly beat random guessing.

## Check it yourself

Every idea is in `data/ledger/`, with the full question, the answer and the result. To play a week again and compare every number:

    node replay.js data/ledger/week-001.jsonl

It needs Node 22 and nothing else. `node test.js` checks the contest itself.

## The files

| File | What it does |
|---|---|
| `engine.js` | the ER, the budget and the referee |
| `problems.js` | the weekly problems |
| `core.js` | the question the models get, how an answer is read, and one turn |
| `run.js` | one hourly turn |
| `replay.js` | checks the record |
| `page.js` | rewrites the top of this page and the chart after every turn |
| `typical.json` | the middle of 60 random weeks on each problem, for comparison |
| `test.js` | checks the contest with a stand-in for the models |

Made by [Jeff Long, JL Intelligence](https://jlintelligence.net).
