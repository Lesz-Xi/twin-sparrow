# XI Entrepreneur · operating model

The detail behind §6: how a small team or one person runs AI-natively. Two practices meet here:
- **Ellipsis's**, as its partner Yariv Adan reports it: self-reported, not verified (stamps from [sources.md](sources.md));
- **Kai-Fu Lee's**, from *AI Native* (2026): an operator's account, drawn largely from his own company and its product, so it is vendor evidence where it reports results.

Statuses come from the verdict in `~/.twin-sparrow/agent/memory/Book Schematics/AI_Native/INDEX.md` §7. "AN" + ID cites a claim in the book's dossiers; G-IDs cite its gap atlas; PT1 is the accepted objection on one-person companies.

## 1. Greenfield and brownfield

- **A new company, or a new workflow:** design it as if AI ran it from the start. Copying people's process gets perhaps 2×, because that process is built around human limits.
- **An existing company:** move what a structure carries before removing it. Surface the tacit knowledge a role or layer holds, put it where the agents work, and only then flatten. Lee's cautionary cases (Block's 40% cut, Zappos, Google's removal of managers) are unverified; the method stands without them.
- **Either way, value needs complementary change.** Workflow, data, skills and responsibility must be redesigned around the new capability, or AI produces activity without results.
- **Ellipsis's other practices:**
  - one entry point to the knowledge (an MCP server over the skills);
  - a funnel, with cheap coverage first and deep compute on the few that matter;
  - the narrow tool when broad SaaS gives 40% of what you need for 5% of its use;
  - operations, marketing and investor-relations agents on top, once data and system are stable;
  - a whole stack under $500 a month;
  - freed time spent on finding people before they're findable, left-field questions and relationships.

*Grounds:* Adan V 24:53, W 9:18, V 25:28, W 7:40, W 18:37, W 20:17, W 25:45 · AN C02–C03, D09–D12 — row 1: survives (the book misreports David's history, G8.14); G7.4 is reconcilable; the restructuring figures are book-era claims.

## 2. Owners and boundaries

- **One objective, one owner.** The owner chooses the problem, defines success, sets limits for data, spend and the point to stop and escalate, and answers for the result. Answering takes the judgment to validate what agents return: accountability without that is a sign-off that exercises no judgment.
- **Authority matches responsibility.** "Only when power, resources, and responsibility all move together is the DRI truly the owner of the outcome."
- **Write boundaries down in advance:** each owner's scope, budget and escalation categories, on one shared map. The leader acts only on true exceptions; "the leader's most important job now is to define the boundary".
- **The one-person-company test.** One task, one owner survives a one-person company only as one objective, one owner, controlled by policy and exceptions. It holds while three conditions do:
  1. escalations × handling time fit one person's judgment;
  2. consequential actions (spending, outside commitments, irreversible changes) are bounded by policy before they run;
  3. results can be checked without fully trusting the layer that summarizes them.

  Otherwise ownership is **liability without control**. A valuation does not settle the question.
- **Friction relocates.** In a one-person company it moves to stating objectives precisely and checking results. Vendors, retainers and contractors leave the headcount, not the system: count them in the cost.
- **Limit by consequence, not by price.** Set spend and data limits by risk; "don't ration AI" and "set spend limits" reconcile only that way.
- **A summarizing agent is a reporting layer.** It compresses, selects and can misstate. Check its reports against the records, and count the checking in the cost.
- *Parked:* measuring the decisions per session that reach the owner, and the time each takes (PT1's variable). This is a measurement to make, not a result we have.

*Grounds:* Adan W 13:09 · AN A10, A19–A20, D05, D07, D18, D25, J16, K02–K03; PT1 P1–P5 (accepted by Chief, 2026-10-26) — row 8: survives in principle; row 9 as amended (G7.15); G6.1 partly answered by the author.

## 3. Where control sits

- **Control moves; it does not vanish.**
  - At copilot level, a person approves each step.
  - At autonomous level, the person sets the goal and limits beforehand, and judges the result after.
  - Agent count is a separate axis from autonomy.
  - For each workflow, state its level and where control sits.
- **Remove a human checkpoint only when three things hold:**
  1. the loop is mature, meaning trust has grown with capability;
  2. its actions are reversible;
  3. exceptions are few.

  Everywhere else, keep the human, genuinely judging. Lee's Tesla example is weaker than presented: Tesla's own manual says the driver drives "at all times".

*Grounds:* AN A04–A05, D22 — row 8; G6.3 partly answered by the author (pp. 86, 88, 140, 153); G7.3 reconcilable in the text; G9.4 (Tesla manual retrieved 2026-10-27).

## 4. Checks that fail differently

- **A check reduces error only as far as it fails differently from the work it checks.** The same model reading the same sources shares the same mistakes. Mix providers or evidence paths, and treat the models' biases as a team to calibrate.
- **A check informs only about what it checks.** "Right output" presupposes a specification; without a cheap, specified check, cost moves into human review.
- **Simulation explores the model, not the market.** A simulated committee or agent debate gives role-shaped disagreement and assumptions explored. It is a thinking aid, not evidence.
- **An assigned challenge supplies arguments, not conviction.** The last bet stays with the person who bears the consequence: "AI cannot be fired, cannot go bankrupt".

*Grounds:* Adan W 10:56, W 16:58 · AN A08, A11–A12, T09, M12, Q10, Q13, Q21 — our inference (the book gives no detection rates); G7.7 reconcilable (role versus belief); G10.10.

## 5. Agents that act

- **Retry by failure type.** A transient read may be retried. A permission failure, a paid call or an action that may have partly happened is never retried automatically.
- **Guardrail realism:**
  - a sandbox cannot test sent emails or payments;
  - auditability is not reversibility;
  - permissions equal to the user's contain misuse rather than prevent it;
  - confirm before irreversible actions.

*Grounds:* AN T11, L15–L17 — row 5: survives as design; weakened in its guarantees (G6.4, G6.5).

## 6. Memory that keeps reasons

- **Learning here means durable context and procedure, not retraining.**
  - Record whether each judgment was adopted, rejected or later revised.
  - A closed loop reads the request, executes, records and measures; stopping at a suggestion is a demo.
  - Completed work becomes a reusable skill file.

  Adan's version: feedback both passive and active, with artifacts rewritten from real cases.
- **Keep state in a folder of record,** with each decision's prediction, reasons and result. Otherwise recorded decisions harden into "what would the founder do?" in a changed world. Versions show how a case evolved.
- **Models are rented:** keep them swappable, and count pass-through cost.

*Grounds:* Adan W 3:49, W 14:14 · AN L19, L20, D28 — G4.5 is open in the book; this design answers it.

## 7. Metrics that stay honest

- **Count cost per accepted result,** review and recovery included, not cost per token.
- **Decide what counts before counting,** measure craft rather than visibility, and don't celebrate a volume metric you disavowed.
- **A ledger opens a factual conversation; it does not close one with a score.** A delivery ratio used in reviews becomes a target: people promise less, promise vaguely, keep work off the record, and good pruning is penalized. Record why a commitment changed.
- **Board and investor numbers must be outcomes.** Counts (skills encoded, the share of owners) fail the stated-path test. Compute ROI is an outcome but carries attribution.
- **A commitment without its own number fades** behind the ones that are counted.

*Grounds:* AN C11, M10–M11, M15–M17, M23, D26–D27, H26 — row 8: weakened in measurement (G2.2, G2.3, G2.4); row 11 (G2.5).

## 8. Keeping judgment exercised

- **Write your position before asking the machine to attack it.** Take hints before answers, and keep some work unassisted.
- **Make every review step a real judgment:** "A sign-off that exercises no judgment trains no one." The institutional form is a written prior judgment before each sign-off, with feedback on its accuracy.
- **In this skill,** the operator's own call is offered before a consequential memo and compared at the postmortem.

*Grounds:* AN H12–H13 — row 10: survives with a collision the book only partly answers (G3.1, G3.2). The evidence is early: one observational study, two preprints and a working paper, one of them randomized. The written-prior mechanism is the verdict's correction, drawn from Shaw and Nave.
