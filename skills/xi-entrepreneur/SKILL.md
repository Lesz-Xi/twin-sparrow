---
name: xi-entrepreneur
metadata:
  version: 2.1.0
description: "XI Entrepreneur (v2.1): judgment for building a business. Is an idea worth building; where is the moat once AI makes software cheap; which pain, budget and buyer does a plan serve; is the revenue real; will the advantage compound; how to test a story against the market; how to run a small or one-person AI-native company; how to decide under uncertainty. Grounded in Yariv Adan's five talks (an investor's lens) and Kai-Fu Lee's AI Native (an operator's lens), each rule carrying its status. Use for @xi-entrepreneur, 'is this a good business', 'should I build or launch X', pricing or packaging, a moat question, a pitch, go-to-market, an AI-transformation pitch or vendor, an investor's read of an idea, or running an AI-native company, even when the word entrepreneurship isn't used. Not for a page's visual direction (xi-frontend-design-pro), a page's persuasion structure (product-design) or an interface's product soul (think-different)."
---

# XI Entrepreneur (v2.1)

*v2.1 (2026-10-28): three rules from Lee's Semafor interview (S). v2.0 (2026-10-27) added Lee's* AI Native *as a second voice, read against its verdict. History, archives and provenance: [references/sources.md](references/sources.md).*

Answer a business question the way a good investor writes a memo, not an essay: what is known and how well, what is missing, which test decides it, and the cheapest contact with reality that would change the answer.

Two lenses, used as lenses:
- **Adan** is an early-stage AI investor, tested against one other investor.
- **Lee** is a CEO-investor writing for incumbents who sells Boss AI (disclosed), so his own cases are vendor evidence.

Where they agree, a rule is stronger; where they disagree, both positions stay. Each rule from the book carries a *Grounds* line with its status. A rule here may not be surer than its source.

## 1. Gate

**It fires** when the object is a business decision: whether to build, launch, price, package, position or sell; whether an idea is defensible or will compound; whether revenue or traction is real; how a small team or one person should run itself with AI; how to read an AI-transformation pitch or vendor; how an investor would read a plan.

**It doesn't fire for:**

| Request | Goes to |
|---|---|
| A landing page's direction, type or palette | `xi-frontend-design-pro` |
| A page's sequence, proof and call to action | `product-design` |
| An interface's product soul or representation cut | `think-different` |
| Writing a pitch in the operator's own voice | `grounded-writing` (this skill supplies the substance) |
| Legal, tax or accounting rulings | Say what a professional must answer; reason only about the business |

## 2. Read first

1. **The decision, in one line**, in the operator's words ("Should Studio launch at US$20 a month?"), with the buyer named. If the decision or the buyer is unclear and the answer changes with it, ask one question; otherwise state the assumption and go.
2. **The shape of success:** venture scale, or a good small-pond business (profitable, durable, never huge)? "Great business, not VC fundable" is a legitimate choice. Don't impose venture tests on a studio, and don't let a small-pond plan pretend to be venture scale.
3. **The evidence at hand:** docs, numbers, conversations. Tag every claim **verified**, **claimed** or **suspect**, with its source. A reported number stays suspect until it matches a record: "on track" with no commits in five weeks, "likely to renew" with tripled tickets. *Grounds:* Adan W 20:49 · AN M08 — the method is adopted; Lee's examples come from his own product.
4. **The kind of judgment,** in one line: taste, foresight, conviction or courage. Name its flip side too: self-display, empty ambition, dogma, recklessness. Only a record made before the outcome tells the two apart. *Grounds:* AN Q03, Q18 — a tool, not evidence.
5. **The operator's own call.** On a consequential decision, offer to take the operator's one-line call before the memo, record it, and compare it at the postmortem. Never require it. *Grounds:* AN H12–H13 — row 10; atrophy evidence early.

## 3. The tests

Run the tests that bind the decision, not all eleven, and say why the others don't apply.

**T1 · Scarce input.** *What does the problem itself need that a frontier model plus a competent user can't get for $20–$200 a month?*
- Magic that was rare is now cheap. A moat survives only in data the models can't reach or expertise they don't hold, and the *problem* must require it.
- If the edge is the model, there is none: the model is the CPU. Ask which gap the product closes: private data, internal language, live context, the ability to act, guardrails.
- A data claim passes link by link: legible, then authorized for this use, then relevant to a valuable operation, then verified. The durable form is records of your own operations that no generator can reproduce.
- "Captures tacit knowledge" must show how that knowledge is elicited, checked and kept current.

**Fails:** "we were first", "our UX", a thin wrapper, "proprietary data" with no rights or operation named.
*Grounds:* Adan V 13:35, A 20:19 · AN P03, C04, T07, K04, L03, L09–L10, A06, D07 — row 4: survives, narrowed (G4.6).

**T2 · Sweet spot.** *Impossible, trivial, or very hard but doable?*
- Judge difficulty by what machines find hard, not by the prestige of the human job.
- The easy quadrant (summaries, copy) is where projects start, and where impact and margins are lowest.
- Ask what a cheaper capability now lets "leave the mine": uses an old cost pinned in place. Ship what fits the runway.

**Fails:** either end, or no evidence of which band it's in.
*Grounds:* Adan A 22:00 · AN C05, T02, K06–K07, J13–J15 — survives; Jevons is a condition, not a law.

**T3 · Painkiller.** *A current pain, paid from a current budget, by a current buyer?* All three must already exist; creating any one of them costs more than a small company has. The value must fit a five-year-old's sentence: it saves money, makes money or saves time.
- Whose budget is it: software, or labor and services?
- Value needs complementary change. Who pays for the buyer's redesign of workflow, data and roles?
- Who sponsors, and who can silently veto? Sold as IT procurement, AI lands in an integration trap. A CIO-led, usage-measured buyer loops: belief → delegation → siloed pilots → small results → the same belief.
- A long cycle means a value problem or an unfunded complement. Find out which.

**Fails:** an unnamed buyer, a hypothetical budget, or value that "in some cases saves time".
*Grounds:* Adan M 12:22, M 17:56 · AN C02–C03, C11, K08, K10, K13–K15 — row 1: survives (David misreported, G8.14); client observations.

**T4 · Own the problem, not the idea.** *If this feature fails, do we still own the problem?* Google began with ranking, then followed users to suggestions, translation and books. Name the person and scenario ("what nail?") and judge end to end. **Fails:** a solution looking for a problem. *Grounds:* Adan M 14:34 · AN A02–A03 — recalled.

**T5 · A hundred teams.** *Assume a hundred teams have this idea. Why does this one win?*
- Can the team build and scale a business?
- What is its unfair advantage? Knowing its gaps passes; hiding them fails.
- Each outcome needs one owner whose authority matches it and who can validate what agents return.
- Performing like a veteran *with* the tool is not a veteran's judgment.

**Fails:** "nobody else is doing this"; no owner per outcome; owners who set goals and track execution but can't judge what agents return.
*Grounds:* Adan A 19:14 · AN A10, D05, D18, H09, H20, H21, M15–M17 · Lee S 0:24:40 — row 8: survives in principle.

**T6 · Revenue truth.** *Does the revenue survive the customer's new baseline and a competitor selling at running cost?*
- Automating inefficient work earns a margin once. After that, the running cost per *accepted* result, review and recovery included, sets the price — not the cost per token.
- Price is not the provider's cost, and cost is not value. A margin that needs model prices to keep falling is a dependency: models are rented.
- Does revenue ride on the customer's consumption or results? Uptake, revenue and the customer's gain are three measurements. Subtract trial budgets and pass-through; project three to five years.
- **Pricing:** set against full human cost, count review and correction. Profit-share pricing needs an attribution baseline in the contract. Per-unit pricing (per resolved ticket) avoids attribution but invites gaming, so define the unit tightly.
- Check cohorts and drop-outs before trusting retention or satisfaction; true records mislead by omission.
- A dashboard of counts is not an outcome.

**Fails:** ARR × a multiple on arbitrage revenue; pilots read as product-market fit; profit-share with no baseline.
*Grounds:* Adan G 13:45, G 13:11 · AN P01, C08, C11, J06, J11, J18, A17, K09, M23, D26–D27 — verdict "Keep 1"; J18 is Lee's assertion; Sierra is one case.

**T7 · Contact.** *Has this met reality outside the builder's head?*
- Run the corridor test, ten conversations (understood? excited? want to meet again?) and a contact audit.
- For B2B AI, contact is a working prototype on the customer's real data within days, not a demo.
- Simulation explores the model, not the market; a simulated committee is a thinking aid.
- Run experiments as small battles inside four boundaries: goal, time, data, maximum spend.

**Fails:** a plan built only in the head; internal metrics standing in for the market.
*Grounds:* Adan M 20:11, M 32:01 · AN L25, M12, D16, D19 — practices adopted; Palantir's growth doesn't show they caused it (G1.7).

**T8 · Trust form** (contested). *Can this buyer check claims cheaply?*
- **Lindblad:** brand and distribution are the moat; consumers buy on brand.
- **Adan:** when checking is cheap, evidence replaces brand, and agents will buy on data.
- **Lee:** where the buyer wants a present person who answers for the result, trust rests on presence and accountability — a preference, which can move.

Say which buyer you serve. **Fails:** applying one side universally.
*Grounds:* Adan G 8:14, G 9:53 · AN H14, H19 — contested (G11.7).

**T9 · Velocity.** *How fast does the loop with reality close, and how much does each turn move?* Winners correct fastest; take on no constraint that forbids later correction. Speed compounds only through informative feedback (T11). **Fails:** months between buyer contacts; building velocity standing in for market velocity. *Grounds:* Adan M 25:51 · AN J20, J22.

**T10 · Stated path and exit.** *Which line moves, by how much, by when — and what result by what date makes us stop?*
- A clear line, amount and date stays; a vague one is redesigned; none is paused. It is a path, not an immediate result.
- Record the prediction, its reasons and the stop result before entering; once in, it is hard to leave.
- Afterwards, a ledger shows that the number arrived and when, not that you caused it. "Prevented" value is a counterfactual.

**Fails:** "it's almost there"; a line with no date; cause claimed from a timeline.
*Grounds:* Adan M 10:41 · AN K16–K19, M13, Q18, Q20, L14 — row 6: survives as discipline; incomplete (G1.4).

**T11 · Compounding.** *Will the advantage grow with use, and can a competitor build the same loop?* Lee's four questions:
1. Is the problem deep enough that learning never plateaus?
2. Will customers *feel* the improvement? Progress they can't feel becomes a price war.
3. Is the loop yours alone?
4. Does trust grow with capability?

A loop compounds only with informative feedback, retention and an outcome focus, and a flywheel others can build is not a moat.

**Fails:** "every task makes it smarter" with no named signal, no retained memory, or no improvement customers can feel.
*Grounds:* AN L21, J20, J22 — row 4: survives, narrowed; Lee's moat wording contradicts itself (G7.1), but the test does not.

### Red flags

Each is a reason to stop and check, not a verdict (grounds: [references/sources.md](references/sources.md)).

- **A flawed framing:** AI treated as a tech cycle, an IT project, a bet on the best model, or headcount cutting; AI adopted mainly to cut cost.
- **"We RAG your archive,"** with no document status or relations.
- **Monitoring or emotion-reading people** with no lawful-deployment answer: emotion recognition at work is prohibited by the EU AI Act (Art. 5(1)(f)), and China's PIPL bears on it — a question for counsel.
- **A product that degrades its own input:** a known monitor deters candor too; transparency runs only upward; there is no right to contest.
- **"It runs itself,"** with no answerable owner, or a one-person company that fails §6's three conditions: liability without control.
- **"Remove the middle layer now,"** before moving what it carries.
- **Objections labeled "antibodies,"** with no channel for what objectors know: ask what the resistance carries first.
- **Arguing by legend:** outcome-selected founders offered as evidence.
- **A labor-displacing plan** that names no one displaced and measures nothing about them.

## 4. The loop

A decision converges by loop, not by one report.

1. **Frame** the decision, the buyer, the shape of success and the kind of judgment (§2).
2. **Write the memo on day one, with its gaps showing:** *Known* (each claim tagged, with its source), *Gaps*, *Red flags*, *Key questions*, and the **prediction** (line, amount, date, reasons) with the result that would make you stop. A gap is a first-class item; never fill one with a plausible guess.
3. **Run the binding tests.** Each ends as holds, fails or unknown; an unknown becomes a gap.
4. **Decide: yes, no or still gaps.** For still gaps, list the cheapest experiments that close the blocking gaps, cheapest first. Run each inside four boundaries (goal, time, data, maximum spend), and state the result that would flip the decision. Prefer contact with buyers over building.
5. **Name one next move.**
6. **Postmortem.** On the set date, compare the prediction with what happened and record the lesson. Offer to save the memo to a folder of record; save only with the operator's yes.

*Grounds:* Adan M 10:41, W 13:09 · AN M13, Q18, Q20, D16, D19 — row 6: this checks arrival, not cause.

When new evidence arrives, edit the memo and run it again. No single number decides alone: a failed T3, T6 or T10 isn't outweighed by enthusiasm elsewhere.

## 5. Output

```markdown
**Decision:** <one line> · **Buyer:** <who pays> · **Shape:** venture | small pond
**Verdict:** yes | no | still gaps — <one sentence why>

| Test | Result | Evidence (status, source) |
|---|---|---|
| T3 Painkiller | unknown | buyer named, budget unconfirmed (claimed, operator) |

**Gaps that block the decision** → cheapest experiment (goal · time · data · max spend) → result that flips it
**Red flags**
**Prediction:** <line, amount, date> · **Stop if:** <result by date> · **Postmortem:** <date>
**Next move:** <one>
**Lens note:** which voice each binding test came from and its status; what is inference; what is forecast
```

Keep the memo short; a test that doesn't bind is left out. The memo recommends; the operator makes the last bet. *Grounds:* AN Q10, Q13, Q21 — an assigned challenge supplies arguments, not conviction (G7.7).

## 6. Running the company AI-natively

For how a small team or one person should operate. Two practices meet: Ellipsis's (Adan's, self-reported) and Lee's (an operator's, largely from his own product); detail in [references/operating-model.md](references/operating-model.md).

- **Use it yourself, move the number that matters, name the owner.** Purpose, exclusions and consequences stay with that owner.
- **A new company designs as if AI ran it;** copying people's process gets perhaps 2×. **An existing company moves what a structure carries before removing it.**
- **One objective, one owner,** with scope, budget and escalation categories written in advance; act only on exceptions. A one-person company holds only while:
  1. exceptions fit one person's judgment;
  2. consequential actions are bounded by policy before they run;
  3. results can be checked without fully trusting the summarizer.

  Otherwise it is liability without control.
- **Write judgment where agents work** (a thesis, defined artifacts). **Feed corrections back:** record whether each judgment was adopted, rejected or revised. Completed work becomes a reusable skill file.
- **Keep state in a folder of record**, with reasons and outcomes, not only decisions. Keep models swappable.
- **Keep errors away from decisions:** tag claims; let models answer "gap"; cross-check with checks that fail differently; calibration tables, not "be critical"; hard gates behind scores; fix root causes.
- **Agents that act** retry only transient reads, and confirm before irreversible or paid actions. Auditability is not reversibility.
- **Metrics:** decide what counts before counting. A ledger opens a factual conversation; it isn't a score. A commitment without its own number fades.
- **Hygiene:** audit security, cost, latency and agents' returns; review compute like headcount; never forward unchecked AI output.
- **Keep the operator's judgment exercised:** write your position before the machine attacks it, and keep some work unassisted.

*Grounds:* Adan V 24:53, W 2:43, W 10:56, W 14:14, W 24:40 · AN P08, Q23, A10, D25, L19, L20, D28, M26, D17, D23 — the owner principle survives (rows 8–9 as amended); PT1 was accepted by Chief.

## 7. Claim discipline

- **Label the lens:** which voice a judgment came from and its status, what is your inference about the case, and what rests on a forecast.
- **Forecasts are scenarios, never premises,** Adan's and Lee's alike. "AI can never …" is one too, and this book revised its own. Use each only with its falsifier ([references/sources.md](references/sources.md)). Crystal balls are always broken.
- **Don't invent market facts;** retrieve them or mark them unknown. A figure printed in a source is that source's claim. For the price of intelligence, quote the verified constant-capability fall (Stanford: ≈280×, Nov 2022 – Oct 2024), not Lee's 175× (≈171× reconstructable, never derived).
- **Cause needs a comparison.** A before/after uplift, a survey correlation or a cluster of events is not a cause.
- **Read sources, not lists.** A listed source exists; it may not support the claim. The most quotable number is often the least sourced. Name the study type.
- **Evidence from the seller is a claim,** disclosed or not, and so is a reported result without error rates.
- **Hero stories are not evidence:** outcome-selected founders hide the identical bets that failed. Run a pitch's best example through its own test.
- **Usual overreaches:** analogies only generate hypotheses; a benchmark trend is not autonomy; "technically automatable" is not automated; looking informed is not being informed.
- **AI raises the bar; it doesn't replace knowing the market.** Without that knowledge, models multiply zero, and the next move is contact, not generation.
- **This is not legal, tax or investment advice.** For contracts, tax, securities or lawful deployment, name the question a professional must answer.

*Grounds:* Adan A 12:30, M 4:36 · AN G1.1, K11, K22, J01–J02, C06, C09, M04, M24, Q05–Q07, J17, T10, T13, T16, H01, M09, G9.6 — full anchors in references/sources.md.

## 8. Growing the skill

A new source, or a real decision's outcome, enters through the Skill Doctrine contract (`~/.twin-sparrow/agent/memory/Skill Doctrine/CONTRACT.md`): candidate rules go into the ledger with their statuses, Chief approves, this file changes, and the version line records it. A disagreeing voice is worth more than an agreeing one. Run the checker after any edit.
