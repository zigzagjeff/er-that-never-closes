# The ER that never closes

A simulated emergency room, and a weekly contest to run it better. Three AI models and a random search get the same patients and the same budget.
It is a simulation. No real hospital or patient is in it.

<!-- LIVE -->
## This week: A budget cut

One nurse fewer by day and one fewer by night, for 56 patients a day instead of 62. A new problem starts Monday, January 4.

**No plan has beaten the opening one yet.**

| Player | Wait score | After 5 ideas | Longest wait in a day | Ideas |
|---|--:|--:|--:|--:|
| Inkling 2 Mini | **1 h 24** |  | 7 h 29 | 0 |
| Random search | **1 h 24** |  | 7 h 29 | 0 |
| GLM-5.3-Flash | **1 h 24** |  | 7 h 29 | 1 |
| DeepSeek V4.1 Flash | **1 h 24** |  | 7 h 29 | 1 |
| Typical random week | 1 h 24 |  |  | 1 |
| No changes | 1 h 24 |  | 7 h 29 |  |

![Best wait score after each idea, for every player. The table above has the current numbers.](data/race.svg)

Lower is better. The dashed line is the middle of 60 separate random weeks on this problem, because one random week can be lucky or unlucky.

### Latest ideas

- **DeepSeek V4.1 Flash**, Tuesday 3:53 PM. “Shift one low-wait morning nurse to the overcrowded 7 pm shift, opening more evening rooms at no added cost.”<br>Move a nurse from 7 am to 11 pm. **Refused, 1.2 min better, but not clearly.**
- **GLM-5.3-Flash**, Tuesday 12:29 PM. “Move a doctor from the quieter 3 pm shift to the 7 pm shift, which has the worst 156-minute wait, keeping the budget unchanged.”<br>Move a doctor from 3 pm to 7 pm. **Refused, 23.1 min worse.**

_Updated Tuesday, December 29 at 3:53 PM in Iowa (21:53 UTC). A turn runs every hour._
<!-- /LIVE -->

## How the contest works

- Every Monday brings a new problem, such as a budget cut or a flu season.
- Each hour one model suggests a plan: who works when, how many ward beds are open, and who is called first.
- A referee tests the plan on days the model has not seen. It is kept only if it is clearly better, twice, and only if the very sick don't wait longer, the
  day's longest wait doesn't grow, and no more than a few extra ward patients a year go to other hospitals.
- Random search only guesses. It never gets more turns than a model.
- A model sees its best plan so far, not its past ideas.

The score is the average wait. Anyone who gives up counts as four hours, or as their real wait if that was longer.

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
